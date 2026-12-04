import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { config, createQueue, getInfo, isInsideStorage } from "@linkgrab/core";
import { CreateJobSchema, UrlSchema, type JobState, type JobView } from "@linkgrab/shared";

const queue = createQueue();
const app = Fastify({ logger: true, trustProxy: true });

await app.register(rateLimit, { max: config.RATE_LIMIT_PER_MINUTE, timeWindow: "1 minute" });

const STATES: Record<string, JobState> = { completed: "done", failed: "failed", active: "active" };
const CONTENT_TYPES: Record<string, string> = { ".mp3": "audio/mpeg", ".mp4": "video/mp4" };
const ID = /^[\w-]+$/;

app.get("/health", async () => ({ ok: true }));

// 1) Look up a link for the preview card.
app.get(
  "/api/info",
  { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
  async (req, reply) => {
    const parsed = UrlSchema.safeParse((req.query as { url?: string }).url);
    if (!parsed.success) return reply.code(400).send({ error: "Please enter a valid http(s) link." });
    try {
      return await getInfo(parsed.data);
    } catch (err) {
      req.log.warn(err);
      return reply
        .code(422)
        .send({ error: "Couldn't read that link. It may be private, unsupported, or blocked." });
    }
  },
);

// 2) Create a download job.
app.post(
  "/api/jobs",
  { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
  async (req, reply) => {
    const parsed = CreateJobSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Invalid request." });
    if ((await queue.getWaitingCount()) >= config.MAX_QUEUE_SIZE) {
      return reply.code(503).send({ error: "We're busy right now. Please try again shortly." });
    }
    const job = await queue.add("download", parsed.data);
    return reply.code(202).send({ id: job.id });
  },
);

// 3) Poll job status (higher limit because the browser polls every second).
app.get(
  "/api/jobs/:id",
  { config: { rateLimit: { max: 180, timeWindow: "1 minute" } } },
  async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const job = ID.test(id) ? await queue.getJob(id) : undefined;
    if (!job) return reply.code(404).send({ error: "Job not found or expired." });
    const state = STATES[await job.getState()] ?? "queued";
    const view: JobView = {
      id,
      state,
      progress: state === "done" ? 100 : typeof job.progress === "number" ? job.progress : 0,
      error: state === "failed" ? job.failedReason : undefined,
      filename: state === "done" ? job.returnvalue?.filename : undefined,
    };
    return view;
  },
);

// 4) Download the finished file.
app.get("/api/jobs/:id/file", async (req, reply) => {
  const id = (req.params as { id: string }).id;
  const job = ID.test(id) ? await queue.getJob(id) : undefined;
  const result = job?.returnvalue;
  if (!job || !result || (await job.getState()) !== "completed") {
    return reply.code(404).send({ error: "File not ready." });
  }
  if (!isInsideStorage(result.filePath) || result.filename === "transcript.json") {
    return reply.code(404).send({ error: "File not found." });
  }
  try {
    const s = await stat(result.filePath);
    const ext = result.filename.slice(result.filename.lastIndexOf(".")).toLowerCase();
    const ascii = result.filename.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
    reply
      .header("Content-Type", CONTENT_TYPES[ext] ?? "application/octet-stream")
      .header("Content-Length", s.size)
      .header(
        "Content-Disposition",
        `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
      );
    return reply.send(createReadStream(result.filePath));
  } catch {
    return reply.code(410).send({ error: "This file has expired. Please download it again." });
  }
});

// 5) Transcript jobs return their cues as JSON (the browser renders text / SRT itself).
app.get("/api/jobs/:id/transcript", async (req, reply) => {
  const id = (req.params as { id: string }).id;
  const job = ID.test(id) ? await queue.getJob(id) : undefined;
  const result = job?.returnvalue;
  if (!job || !result || result.filename !== "transcript.json" || (await job.getState()) !== "completed") {
    return reply.code(404).send({ error: "Transcript not ready." });
  }
  if (!isInsideStorage(result.filePath)) return reply.code(404).send({ error: "Transcript not found." });
  try {
    return JSON.parse(await readFile(result.filePath, "utf8"));
  } catch {
    return reply.code(410).send({ error: "This transcript has expired. Please fetch it again." });
  }
});

const close = async () => {
  await app.close();
  await queue.close();
  process.exit(0);
};
process.on("SIGINT", close);
process.on("SIGTERM", close);

await app.listen({ port: config.PORT, host: "0.0.0.0" });
