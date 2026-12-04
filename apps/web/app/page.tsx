import Link from "next/link";
import type { ReactNode } from "react";
import { AudioIcon, TranscriptIcon, VideoIcon } from "@/components/icons";

const tools: { href: string; title: string; text: string; icon: ReactNode; soon?: boolean }[] = [
  { href: "/video", title: "Video", text: "Download as MP4 in the resolution you choose.", icon: <VideoIcon /> },
  { href: "/audio", title: "Audio", text: "Extract the sound as MP3 at 128, 192, or 320 kbps.", icon: <AudioIcon /> },
  { href: "/transcript", title: "Transcript", text: "Read or copy the transcript in the spoken language, or save it as TXT or SRT.", icon: <TranscriptIcon /> },
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">Paste a link. Pick a format.</p>
        <h1>Save video, audio, and transcripts from a link.</h1>
        <p className="lead">Choose what you need, and we'll take it from there.</p>
      </section>

      <section className="grid" aria-label="Choose a tool">
        {tools.map((t) =>
          t.soon ? (
            <div key={t.href} className="card soon" aria-disabled="true">
              <span className="icon">{t.icon}</span>
              <h2>{t.title} <span className="badge">Soon</span></h2>
              <p>{t.text}</p>
            </div>
          ) : (
            <Link key={t.href} href={t.href} className="card">
              <span className="icon">{t.icon}</span>
              <h2>{t.title}</h2>
              <p>{t.text}</p>
              <span className="go">Open →</span>
            </Link>
          ),
        )}
      </section>
    </>
  );
}
