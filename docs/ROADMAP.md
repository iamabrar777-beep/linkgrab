# Roadmap

- [x] Foundation: monorepo, queue, worker, API, UI, Docker, CI, tests
- [x] Quality picker (resolution + MP3 bitrate, size estimates, audio-only sources)
- [x] Redesign: home page + one page per tool (/video, /audio), light minimal theme
- [x] Transcripts, stage 1: one step, spoken language only (creator's captions, else auto-generated), on-page view + copy, TXT/SRT download
- [ ] Transcripts, stage 2: generate a transcript from the audio (language auto-detected) when a video has no captions in the spoken language
- [ ] SSRF protection + stricter input validation
- [ ] Observability (structured logs, metrics, error tracking)
- [ ] Accounts/limits, S3-compatible storage for multi-server setups
- [ ] Auto-update yt-dlp (scheduled), since sites change often
- [ ] Integration tests with a fake yt-dlp binary
- [ ] Cache transcripts per video (reduces YouTube requests and rate limiting)
- [ ] YouTube access plan for a public server (datacenter IPs are often blocked; proxies, or accept failures)
- Decided: no translated transcripts (YouTube rate-limits machine translations heavily; adds cost and quality problems)
