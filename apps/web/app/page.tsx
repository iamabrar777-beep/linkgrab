"use client";
import { useEffect, useState } from "react";
import type { Format, JobView, MediaInfo } from "@linkgrab/shared";

const fmtDuration = (s?: number) =>
  s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "";

export default function Home() {
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [looking, setLooking] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState("");

  async function lookup(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setInfo(null); setJob(null); setJobId(null); setLooking(true);
    try {
      const r = await fetch(`/api/info?url=${encodeURIComponent(url.trim())}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Something went wrong.");
      setInfo(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLooking(false);
    }
  }

  async function start(format: Format) {
    setError(""); setJob(null);
    try {
      const r = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), format }),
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
            <div className="actions">
              <button className="btn" disabled={busy} onClick={() => start("mp4")}>MP4 (video)</button>
              <button className="btn ok" disabled={busy} onClick={() => start("mp3")}>MP3 (audio)</button>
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
