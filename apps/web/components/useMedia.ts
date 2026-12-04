"use client";
import { useCallback, useEffect, useState } from "react";
import type { CaptionKind, CreateJobInput, Format, JobView, MediaInfo } from "@linkgrab/shared";

/** All the lookup / job / polling logic, shared by every tool page. */
export function useMedia() {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [looking, setLooking] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState("");

  const lookup = useCallback(async () => {
    setError(""); setInfo(null); setJob(null); setJobId(null); setLooking(true);
    try {
      const r = await fetch(`/api/info?url=${encodeURIComponent(url.trim())}`);
      const data: MediaInfo & { error?: string } = await r.json();
      if (!r.ok) throw new Error(data.error || "Something went wrong.");
      setInfo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLooking(false);
    }
  }, [url]);

  const createJob = useCallback(
    async (body: Omit<CreateJobInput, "url">) => {
      setError(""); setJob(null);
      try {
        const r = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: url.trim(), ...body }),
        });
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Could not start the download.");
        setJobId(String(data.id));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not start the download.");
      }
    },
    [url],
  );

  const start = useCallback(
    (format: Format, quality?: number) => createJob({ format, quality }),
    [createJob],
  );

  const startTranscript = useCallback(
    (lang: string, captionKind: CaptionKind) => createJob({ format: "transcript", lang, captionKind }),
    [createJob],
  );

  const reset = useCallback(() => {
    setUrl(""); setInfo(null); setJob(null); setJobId(null); setError("");
  }, []);

  // Poll the job until it finishes or fails.
  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await fetch(`/api/jobs/${jobId}`);
        if (stopped) return;
        if (!r.ok) { setError("This download expired. Please try again."); setJobId(null); return; }
        const j: JobView = await r.json();
        setJob(j);
        if (j.state === "failed") { setError(j.error || "Download failed."); return; }
        if (j.state === "done") return;
      } catch { /* transient network error: keep polling */ }
      timer = setTimeout(tick, 1000);
    };
    timer = setTimeout(tick, 0);
    return () => { stopped = true; clearTimeout(timer); };
  }, [jobId]);

  const busy = !!jobId && job?.state !== "done" && job?.state !== "failed";
  return { url, setUrl, info, looking, job, error, busy, lookup, start, startTranscript, reset };
}
