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
1. `GET /api/info?url=` -> title/thumbnail/duration plus `videoOptions` / `audioOptions` (resolutions, bitrates, size estimates).
2. `POST /api/jobs {url, format, quality?}` -> `202 {id}`. `quality` = resolution (mp4) or kbps (mp3).
3. `GET /api/jobs/:id` (poll) -> `{state, progress, error?, filename?}`.
4. `GET /api/jobs/:id/file` -> the file. Files are deleted after FILE_TTL_MINUTES.

## Transcript flow
1. `POST /api/jobs {url, format:"transcript"}`. No language choice: the server picks the source itself.
2. The worker looks the video up, then `chooseCaption` picks the track in the **spoken** language:
   the creator's captions if they exist in that language, else YouTube's auto-generated captions for it.
   Machine translations are never used. If nothing matches, the job fails with a friendly message
   (stage 2 will generate a transcript from the audio here instead).
3. The worker parses json3/vtt/srt into cues (removing rolling duplicates) and writes `transcript.json`
   (title, language, source, cues).
4. `GET /api/jobs/:id/transcript` returns it. The browser renders text/SRT itself
   (`packages/shared/src/transcript.ts`), so the timestamp toggle, copy, and downloads need no extra requests.

## Adding a feature (e.g. a new tool)
Add a value to `FORMATS`/a new job type in `shared`, handle it in `core` (new processor next to `ytdlp.ts`),
and branch on it in the worker. The api and UI flow stays the same.

## Security notes
- URLs must be http(s); passed to yt-dlp as an argument array after `--` (no shell).
- Per-route rate limits, queue-size cap, size and duration caps, job timeouts.
- Still to add for public launch: SSRF protection (block private/internal IPs), abuse monitoring, a ToS/DMCA page.

## Web app structure
- `app/page.tsx` home with one card per tool; `app/video`, `app/audio`, `app/transcript` are the tool pages.
- `components/Tool.tsx` renders a tool page for a given kind; `components/useMedia.ts` holds the lookup/job/polling logic.
- Adding a tool = a new route, a card on the home page, and a nav entry in `components/Nav.tsx`.
