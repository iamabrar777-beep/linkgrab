import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/icons";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LinkGrab", template: "%s · LinkGrab" },
  description: "Paste a link. Save the video, the audio, or the transcript.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="container bar-row">
            <Link href="/" className="logo"><LogoMark /> LinkGrab</Link>
            <Nav />
          </div>
        </header>
        <main className="container">{children}</main>
        <footer className="container site-footer">
          Only download content you have the right to. Files are deleted after 30 minutes.
        </footer>
      </body>
    </html>
  );
}
