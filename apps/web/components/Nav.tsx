"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/video", label: "Video" },
  { href: "/audio", label: "Audio" },
  { href: "/transcript", label: "Transcript", soon: true },
];

export default function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Tools">
      <ul className="nav">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className={pathname === i.href ? "active" : ""}>
              {i.label}
              {i.soon && <span className="badge">Soon</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
