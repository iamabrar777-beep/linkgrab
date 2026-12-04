"use client";
import { useEffect, useState } from "react";
import type { AudioOption, Format, JobView, MediaInfo, VideoOption } from "@linkgrab/shared";

const fmtDuration = (s?: number) =>
  s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "";

const fmtSize = (b?: number) => {
  if (!b) return "";
  const mb = b / (1024 * 1024);
  return mb >= 1024 ? `~${(mb / 1024).toFixed(1)} GB` : `~${Math.max(1, Math.round(mb))} MB`;
};

const videoLabel = (o: VideoOption) =>
  [o.label, fmtSize(o.sizeBytes), o.tooLarge ? "(too large)" : ""].filter(Boolean).join(" · ");
const audioLabel = (o: AudioOption) =>
  [`${o.bitrate} kbps`, fmtSize(o.sizeBytes)].filter(Boolean).join(" · ");

export default function Home() {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [looking, setLooking] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState("");
  const [videoRes, setVideoRes] = useState<number | null>(null);
  const [audioBr, setAudioBr] = useState<number>(192);

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setInfo(null); setJob(null); setJobId(null); setLooking(true);
    try {
      const r = await fetch(`/api/info?url=${encodeURIComponent(url.trim())}`);
      const data: MediaInfo & { error?: string } = await r.json();
      if (!r.ok) throw new Error(data.error || "Something went wrong.");
      setInfo(data);
      // Default: best resolution that fits the size limit, and 192 kbps audio.
      setVideoRes(data.videoOptions.find((o) => !o.tooLarge)?.res ?? data.videoOptions[0]?.res ?? null);
      setAudioBr(192);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLooking(false);
    }
  }

  async function start(format: Format, quality?: number) {
    setError(""); setJob(null);
    try {
      const r = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), format, quality }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Could not start the download.");
      setJobId(String(data.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the download.");
    }
  }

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
  const selectedVideo = info?.videoOptions.find((o) => o.res === videoRes);

  return (
    <main>
      <h1>LinkGrab</h1>
      <p className="muted">Paste a video link and choose a format.</p>

      <form onSubmit={lookup}>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." required />
        <button className="btn" disabled={looking || busy}>{looking ? "Checking..." : "Go"}</button>
      </form>

      {error && <p className="error">{error}</p>}

      {info && (
        <div className="card">
          <div className="row">
            {info.thumbnail && <img src={info.thumbnail} alt="" />}
            <div>
              <strong>{info.title}</strong>
              <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>
                {[info.uploader, fmtDuration(info.duration)].filter(Boolean).join(" · ")}
              </div>
            </div>
          </div>

          {job?.state === "done" ? (
            <div className="actions">
              <a className="btn ok" href={`/api/jobs/${job.id}/file`}>Save file</a>
            </div>
          ) : (
            <div className="picks">
              {info.videoOptions.length > 0 && (
                <div className="pick">
                  <label htmlFor="video">Video</label>
                  <select id="video" value={videoRes ?? ""} disabled={busy} onChange={(e) => setVideoRes(Number(e.target.value))}>
                    {info.videoOptions.map((o) => (
                      <option key={o.res} value={o.res} disabled={o.tooLarge}>{videoLabel(o)}</option>
                    ))}
                  </select>
                  <button
                    className="btn"
                    disabled={busy || videoRes === null || !!selectedVideo?.tooLarge}
                    onClick={() => start("mp4", videoRes ?? undefined)}
                  >
                    MP4
                  </button>
                </div>
              )}
              <div className="pick">
                <label htmlFor="audio">Audio</label>
                <select id="audio" value={audioBr} disabled={busy} onChange={(e) => setAudioBr(Number(e.target.value))}>
                  {info.audioOptions.map((o) => (
                    <option key={o.bitrate} value={o.bitrate}>{audioLabel(o)}</option>
                  ))}
                </select>
                <button className="btn ok" disabled={busy} onClick={() => start("mp3", audioBr)}>MP3</button>
              </div>
            </div>
          )}

          {busy && (
            <>
              <div className="bar"><div style={{ width: `${job?.progress ?? 0}%` }} /></div>
              <p className="muted" style={{ fontSize: 14 }}>
                {job?.state === "active" ? `Working... ${job.progress}%` : "Waiting in queue..."}
              </p>
            </>
          )}
        </div>
      )}
    </main>
  );
}
