import Link from "next/link";

export const metadata = { title: "Transcript" };

export default function TranscriptPage() {
  return (
    <section className="tool">
      <Link href="/" className="back">← All tools</Link>
      <h1>Transcripts</h1>
      <p className="lead">Coming soon: captions as plain text or subtitle files.</p>
    </section>
  );
}
