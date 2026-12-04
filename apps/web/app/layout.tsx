import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "LinkGrab", description: "Paste a link, get MP3 or MP4." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
