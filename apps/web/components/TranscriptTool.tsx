"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toSrt, toText, type CaptionTrack, type Cue } from "@linkgrab/shared";
import { useMedia } from "./useMedia";

const keyOf = (t: CaptionTrack) => `${t.kind}:${t.lang}`;
const labelOf = (t: CaptionTrack) => (t.kind === "auto" ? `${t.name} (auto-generated)` : t.name);

const fmtDuration = (s?: number) =>
  s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "";

export default function TranscriptTool() {
  const m = useMedia();
  const [trackKey, setTrackKey] = useState("");
  const [cues, setCues] = useState<Cue[] | null>(null);
  const [timestamps, setTimestamps] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState("");

  const tracks = m.info?.captions ?? [];
  const track = tracks.find((t) => keyOf(t) === trackKey);
  const inVideo = tracks.filter((t) => t.kind !== "translated");
  const translated = tracks.filter((t) => t.kind === "translated");

  // New link -> pick a sensible default track and clear any old transcript.
  useEffect(() => {
    setCues(null); setLoadError("");
    setTrackKey(m.info?.captions[0] ? keyOf(m.info.captions[0]) : "");
  }, [m.info]);

  // When the job finishes, fetch the cues.
  const jobId = m.job?.id;
  const jobDone = m.job?.state === "done";
  useEffect(() => {
    if (!jobDone || !jobId) return;
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`/api/jobs/${jobId}/transcript`);
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Couldn't load the transcript.");
        if (!cancelled) setCues(data.cues);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Couldn't load the transcript.");
      }
    })();
    return () => { cancelled = true; };
  }, [jobDone, jobId]);

  const text = useMemo(() => (cues ? toText(cues, { timestamps }) : ""), [cues, timestamps]);

  function get() {
    if (!track) return;
    setCues(null); setLoadError("");
    void m.startTranscript(track.lang, track.kind);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function download(ext: "txt" | "srt") {
    if (!cues) return;
    const content = ext === "txt" ? text : toSrt(cues);
    const base = (m.info?.title ?? "transcript").replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 80) || "transcript";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    a.download = `${base}.${track?.lang ?? "transcript"}.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const error = m.error || loadError;

  return (
    <section className="tool">
      <Link href="/" className="back">← All tools</Link>
      <h1>Transcript</h1>
      <p className="lead">Paste a link, choose a language, and read, copy, or save the text.</p>

      <form className="linkform" onSubmit={(e) => { e.preventDefault(); void m.lookup(); }}>
        <input
          type="url"
          value={m.url}
          onChange={(e) => m.setUrl(e.target.value)}
          placeholder="Paste a link, e.g. https://..."
          aria-label="Video link"
          required
        />
        <button className="btn primary" disabled={m.looking || m.busy}>
          {m.looking ? "Checking…" : "Continue"}
        </button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}

      {m.info && (
        <div className="panel">
          <div className="media">
            {m.info.thumbnail && <img src={m.info.thumbnail} alt="" />}
            <div>
              <h2>{m.info.title}</h2>
              <p className="meta">
                {[m.info.uploader, fmtDuration(m.info.duration)].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>

          {tracks.length === 0 ? (
            <p className="note">
              This video has no captions we can use. Generating a transcript from the audio is coming soon.
            </p>
          ) : (
            <>
              <label className="label" htmlFor="lang">Language</label>
              <select id="lang" className="select" value={trackKey} disabled={m.busy} onChange={(e) => setTrackKey(e.target.value)}>
                {inVideo.length > 0 && (
                  <optgroup label="Captions in this video">
                    {inVideo.map((t) => <option key={keyOf(t)} value={keyOf(t)}>{labelOf(t)}</option>)}
                  </optgroup>
                )}
                {translated.length > 0 && (
                  <optgroup label="Auto-translated">
                    {translated.map((t) => <option key={keyOf(t)} value={keyOf(t)}>{labelOf(t)}</option>)}
                  </optgroup>
                )}
              </select>
              {track?.kind === "translated" && (
                <p className="note">Machine translation can contain mistakes, especially with names and slang.</p>
              )}
              {track?.kind === "auto" && (
                <p className="note">Auto-generated captions may contain mistakes, especially with names and slang.</p>
              )}

              <div className="actions">
                <button className="btn primary" disabled={m.busy || !track} onClick={get}>
                  {m.busy ? "Fetching captions…" : cues ? "Get another language" : "Get transcript"}
                </button>
                {(cues || m.info) && !m.busy && cues && (
                  <button className="btn" onClick={m.reset}>Start over</button>
                )}
              </div>
            </>
          )}

          {cues && (
            <div className="viewer">
              <div className="toolbar">
                <label className="toggle">
                  <input type="checkbox" checked={timestamps} onChange={(e) => setTimestamps(e.target.checked)} />
                  Timestamps
                </label>
                <div className="toolbar-actions">
                  <button className="btn" onClick={copy}>{copied ? "Copied ✓" : "Copy text"}</button>
                  <button className="btn" onClick={() => download("txt")}>Download .txt</button>
                  <button className="btn" onClick={() => download("srt")}>Download .srt</button>
                </div>
              </div>
              <div className="transcript" tabIndex={0} aria-label="Transcript text">{text}</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
