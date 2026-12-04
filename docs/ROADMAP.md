# Roadmap

- [x] Foundation: monorepo, queue, worker, API, UI, Docker, CI, tests
- [x] Quality picker (resolution + MP3 bitrate, size estimates, audio-only sources)
- [x] Redesign: home page + one page per tool (/video, /audio), light minimal theme
- [x] Transcripts, stage 1: existing captions (uploaded, auto-generated, auto-translated), on-page view + copy, TXT/SRT download
- [ ] Transcripts, stage 2: generate a transcript from the audio when a video has no captions (Whisper local vs cloud speech API)
- [ ] Transcripts, stage 3: translate transcripts for sources that can't auto-translate
- [ ] SSRF protection + stricter input validation
- [ ] Observability (structured logs, metrics, error tracking)
- [ ] Accounts/limits, S3-compatible storage for multi-server setups
- [ ] Auto-update yt-dlp (scheduled), since sites change often
- [ ] Integration tests with a fake yt-dlp binary
