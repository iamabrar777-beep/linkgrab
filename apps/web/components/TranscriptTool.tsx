"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toSrt, toText, type TranscriptResult } from "@linkgrab/shared";
import { useMedia } from "./useMedia";

const fmtDuration = (s?: number) =>
  s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "";

export default function TranscriptTool() {
  const m = useMedia();
  const [result, setResult] = useState<TranscriptResult | null>(null);
  const [timestamps, setTimestamps] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loadError, setLoadError] = useState("");

  // When the job finishes, fetch the transcript.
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
        if (!cancelled) setResult(data);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Couldn't load the transcript.");
      }
    })();
    return () => { cancelled = true; };
  }, [jobDone, jobId]);

  const text = useMemo(() => (result ? toText(result.cues, { timestamps }) : ""), [result, timestamps]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setResult(null); setLoadError("");
    void m.startTranscript();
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
    if (!result) return;
    const content = ext === "txt" ? text : toSrt(result.cues);
    const base = result.title.replace(/[\\/:*?"<>|]+/g, "").trim().slice(0, 80) || "transcript";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
    a.download = `${base}.${result.lang}.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function startOver() {
    setResult(null); setLoadError("");
    m.reset();
  }

  const error = m.error || loadError;

  return (
    <section className="tool">
      <Link href="/" className="back">← All tools</Link>
      <h1>Transcript</h1>
      <p className="lead">Paste a link and get the transcript in the language spoken in the video.</p>

      <form className="linkform" onSubmit={submit}>
        <input
          type="url"
          value={m.url}
          onChange={(e) => m.setUrl(e.target.value)}
          placeholder="Paste a link, e.g. https://..."
          aria-label="Video link"
          required
        />
        <button className="btn primary" disabled={m.busy}>
          {m.busy ? "Working…" : "Get transcript"}
        </button>
      </form>

      {m.busy && <p className="meta" aria-live="polite">Fetching the captions…</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {result && (
        <div className="panel">
          <div className="media">
            {result.thumbnail && <img src={result.thumbnail} alt="" />}
            <div>
              <h2>{result.title}</h2>
              <p className="meta">
                {[result.uploader, fmtDuration(result.duration)].filter(Boolean).join(" · ")}
              </p>
              <p className="tags">
                <span className="tag">{result.langName}</span>
                <span className="tag plain">
                  {result.source === "uploaded" ? "Creator's captions" : "Auto-generated captions"}
                </span>
              </p>
            </div>
          </div>

          {result.source === "auto" && (
            <p className="note">Auto-generated captions may contain mistakes, especially with names and slang.</p>
          )}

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

          <div className="actions">
            <button className="btn" onClick={startOver}>Start over</button>
          </div>
        </div>
      )}
    </section>
  );
}
