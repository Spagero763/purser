"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const links = [
  ["The case", "#case"],
  ["How it works", "#how"],
  ["Live", "#live"],
  ["Set up", "#setup"],
  ["Proof", "#proof"],
  ["Developers", "#developers"],
] as const;

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-[background,border-color,backdrop-filter] duration-300 ${
        scrolled ? "border-b border-rule bg-paper/75 backdrop-blur-md" : "border-b border-transparent"
      }`}
    >
      <div className="shell flex h-16 items-center justify-between gap-6">
        <Link href="/" className="flex items-baseline gap-2 no-underline">
          <Mark />
          <span className="display text-[22px]">Purser</span>
        </Link>
        <nav className="hidden items-center gap-6 text-[14px] text-muted lg:flex">
          {links.map(([label, href]) => (
            <a key={href} href={href} className="no-underline transition-colors hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
        <Link
          href="/new"
          className="rounded-full bg-ink px-4 py-2 text-[14px] font-medium text-stock no-underline transition-transform hover:-translate-y-px"
        >
          Open a budget
        </Link>
      </div>
    </header>
  );
}

// Three punched slots, the last one stamped: the product in one glyph.
export function Mark() {
  return (
    <svg width="26" height="14" viewBox="0 0 26 14" aria-hidden className="translate-y-[1px]">
      <circle cx="4" cy="7" r="3.2" fill="var(--person)" />
      <circle cx="13" cy="7" r="3.2" fill="var(--person)" />
      <circle cx="22" cy="7" r="3.2" fill="none" stroke="var(--refused)" strokeWidth="1.6" />
      <path d="M19.6 4.6l4.8 4.8" stroke="var(--refused)" strokeWidth="1.6" />
    </svg>
  );
}
