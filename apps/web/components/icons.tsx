import type { SVGProps } from "react";

const base: SVGProps<SVGSVGElement> = {
  width: 24, height: 24, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round",
  "aria-hidden": true,
};

export const VideoIcon = () => (
  <svg {...base}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M10.5 9.5v5l4.2-2.5-4.2-2.5Z" /></svg>
);
export const AudioIcon = () => (
  <svg {...base}><path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></svg>
);
export const TranscriptIcon = () => (
  <svg {...base}><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
);
export const LogoMark = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden>
    <rect width="28" height="28" rx="8" fill="#18181b" />
    <path d="M14 8v9m0 0-3.5-3.5M14 17l3.5-3.5M9 20h10" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);
