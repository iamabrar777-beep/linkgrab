# LinkGrab

Paste a video link, preview it, download as MP3 or MP4.

    apps/web      Next.js UI
    apps/api      Fastify API (jobs, status, file delivery)
    apps/worker   BullMQ worker that runs yt-dlp + ffmpeg
    packages/shared  Types + zod schemas (browser-safe)
    packages/core    Config, queue, yt-dlp wrapper, storage cleanup
    docs/         Architecture + roadmap

## Quick start (local)
Requires Node 22, Redis, yt-dlp and ffmpeg on your PATH.

    cp .env.example .env
    npm install
    npm run dev          # api :4000, worker, web :3000

Open http://localhost:3000

## Docker
    docker compose up --build

## Scripts
    npm run typecheck | npm test | npm run build

See docs/ARCHITECTURE.md and docs/ROADMAP.md.
