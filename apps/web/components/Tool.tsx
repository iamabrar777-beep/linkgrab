"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMedia } from "./useMedia";

type Kind = "video" | "audio";

const COPY = {
  video: {
    title: "Video downloader",
    lead: "Paste a link, choose a resolution, and get an MP4.",
    label: "Resolution",
  },
  audio: {
    title: "Audio extractor",
    lead: "Paste a link and get just the sound as an MP3.",
    label: "Audio quality",
  },
};

const fmtDuration = (s?: number) =>
  s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "";

const fmtSize = (b?: number) => {
  if (!b) return "";
  const mb = b / (1024 * 1024);
  return mb >= 1024 ? `~${(mb / 1024).toFixed(1)} GB` : `~${Math.max(1, Math.round(mb))} MB`;
};

function Chip(props: { label: string; hint?: string; selected: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.selected}
      disabled={props.disabled}
      className={`chip${props.selected ? " on" : ""}`}
      onClick={props.onClick}
    >
      <span>{props.label}</span>
      {props.hint && <small>{props.hint}</small>}
    </button>
  );
}

export default function Tool({ kind }: { kind: Kind }) {
  const m = useMedia();
  const copy = COPY[kind];
  const [res, setRes] = useState<number | null>(null);
  const [bitrate, setBitrate] = useState(192);

  // Sensible defaults whenever a new link is loaded.
  useEffect(() => {
    if (!m.info) return;
    setRes(m.info.videoOptions.find((o) => !o.tooLarge)?.res ?? null);
    setBitrate(192);
  }, [m.info]);

  const done = m.job?.state === "done";
  const noVideo = kind === "video" && !!m.info && m.info.videoOptions.length === 0;
  const allTooLarge = kind === "video" && !!m.info && m.info.videoOptions.length > 0 && res === null;
  const selected = m.info?.videoOptions.find((o) => o.res === res);

  const go = () =>
    kind === "video" ? m.start("mp4", res ?? undefined) : m.start("mp3", bitrate);

  return (
    <section className="tool">
      <Link href="/" className="back">← All tools</Link>
      <h1>{copy.title}</h1>
      <p className="lead">{copy.lead}</p>

      <form
        className="linkform"
        onSubmit={(e) => { e.preventDefault(); void m.lookup(); }}
      >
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

      {m.error && <p className="error" role="alert">{m.error}</p>}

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

          {done ? (
            <div className="actions">
              <a className="btn primary" href={`/api/jobs/${m.job?.id}/file`}>Save file</a>
              <button className="btn" onClick={m.reset}>Start over</button>
            </div>
          ) : noVideo ? (
            <p className="note">
              This link has no video, only audio. Try the <Link href="/audio">Audio tool</Link> instead.
            </p>
          ) : (
            <>
              <p className="label">{copy.label}</p>
              <div className="chips" role="radiogroup" aria-label={copy.label}>
                {kind === "video"
                  ? m.info.videoOptions.map((o) => (
                      <Chip
                        key={o.res}
                        label={o.label}
                        hint={o.tooLarge ? "Too large" : fmtSize(o.sizeBytes)}
                        selected={res === o.res}
                        disabled={o.tooLarge || m.busy}
                        onClick={() => setRes(o.res)}
                      />
                    ))
                  : m.info.audioOptions.map((o) => (
                      <Chip
                        key={o.bitrate}
                        label={`${o.bitrate} kbps`}
                        hint={fmtSize(o.sizeBytes)}
                        selected={bitrate === o.bitrate}
                        disabled={m.busy}
                        onClick={() => setBitrate(o.bitrate)}
                      />
                    ))}
              </div>

              {allTooLarge && (
                <p className="note">Every resolution of this video is over the size limit.</p>
              )}

              <div className="actions">
                <button
                  className="btn primary"
                  disabled={m.busy || allTooLarge || (kind === "video" && !selected)}
                  onClick={go}
                >
                  {m.busy
                    ? "Working…"
                    : kind === "video"
                      ? `Download MP4${selected ? ` · ${selected.label}` : ""}`
                      : `Download MP3 · ${bitrate} kbps`}
                </button>
              </div>
            </>
          )}

          {m.busy && (
            <div className="progress" aria-live="polite">
              <div className="bar"><div style={{ width: `${m.job?.progress ?? 0}%` }} /></div>
              <p className="meta">
                {m.job?.state === "active" ? `Working… ${m.job.progress}%` : "Waiting in queue…"}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
