# Architecture

    Browser -> web (Next.js) --/api proxy--> api (Fastify) -> Redis queue -> worker -> yt-dlp/ffmpeg
                                                 ^                              |
                                                 +------- shared file volume ---+

- **web**: UI only. Never runs downloads.
- **api**: validates input, rate-limits, enqueues jobs, reports status, streams finished files.
- **worker**: the only process that runs yt-dlp/ffmpeg. Scale it independently (WORKER_CONCURRENCY or more replicas).
- **packages/core**: config (env validated by zod), queue setup, yt-dlp wrapper, storage cleanup.
- **packages/shared**: types + zod schemas used by both web and server, so the API contract lives in one place.

## Job flow
1. `GET /api/info?url=` -> title/thumbnail/duration for the preview.
2. `POST /api/jobs {url, format}` -> `202 {id}`.
3. `GET /api/jobs/:id` (poll) -> `{state, progress, error?, filename?}`.
4. `GET /api/jobs/:id/file` -> the file. Files are deleted after FILE_TTL_MINUTES.

## Adding a feature (e.g. transcripts)
Add a value to `FORMATS`/a new job type in `shared`, handle it in `core` (new processor next to `ytdlp.ts`),
and branch on it in the worker. The api and UI flow stays the same.

## Security notes
- URLs must be http(s); passed to yt-dlp as an argument array after `--` (no shell).
- Per-route rate limits, queue-size cap, size and duration caps, job timeouts.
- Still to add for public launch: SSRF protection (block private/internal IPs), abuse monitoring, a ToS/DMCA page.
