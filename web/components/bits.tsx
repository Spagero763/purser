"use client";

import { motion } from "motion/react";
import { explorer, short } from "@/lib/chain";

export function Pill({ address, label, tone = "ink" }: { address: string; label?: string; tone?: Tone }) {
  return (
    <a
      href={explorer("address", address)}
      target="_blank"
      rel="noreferrer"
      className={`num inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12.5px] no-underline transition-colors hover:bg-faint ${toneBorder[tone]}`}
    >
      {label ? <span className="font-sans text-[12px] text-muted">{label}</span> : null}
      {short(address)}
    </a>
  );
}

export type Tone = "ink" | "paid" | "refused" | "person" | "service";

const toneBorder: Record<Tone, string> = {
  ink: "border-rule text-ink",
  paid: "border-paid/40 text-paid",
  refused: "border-refused/40 text-refused",
  person: "border-person/40 text-person",
  service: "border-service/40 text-service",
};

export function Stamp({ kind, small }: { kind: "paid" | "refused"; small?: boolean }) {
  const paid = kind === "paid";
  return (
    <motion.span
      initial={{ scale: 1.9, opacity: 0, rotate: paid ? -14 : 10 }}
      animate={{ scale: 1, opacity: 1, rotate: paid ? -6 : 5 }}
      transition={{ type: "spring", stiffness: 520, damping: 22 }}
      className={`num inline-block rounded-[5px] border-2 font-medium uppercase tracking-[0.12em] ${
        small ? "px-1.5 py-0 text-[10.5px]" : "px-2 py-0.5 text-[12px]"
      } ${paid ? "border-paid text-paid" : "border-refused text-refused"}`}
      style={{ boxShadow: `inset 0 0 0 1px ${paid ? "rgba(23,96,74,.25)" : "rgba(194,58,34,.25)"}` }}
    >
      {paid ? "Paid" : "Refused"}
    </motion.span>
  );
}

// A person's day: one hole per payment allowed, punched as payments land.
export function Slots({ used, limit, tone = "person", size = 12 }: { used: number; limit: number; tone?: Tone; size?: number }) {
  const fill = tone === "service" ? "var(--service)" : "var(--person)";
  return (
    <span className="inline-flex items-center gap-[5px]" aria-label={`${used} of ${limit} used today`}>
      {Array.from({ length: limit }, (_, i) => (
        <motion.span
          key={i}
          initial={false}
          animate={{ backgroundColor: i < used ? fill : "rgba(0,0,0,0)", scale: i === used - 1 ? [1.35, 1] : 1 }}
          transition={{ duration: 0.35 }}
          className="inline-block rounded-full"
          style={{ width: size, height: size, border: `1.5px solid ${fill}` }}
        />
      ))}
    </span>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="eyebrow mb-4">{children}</p>;
}

export function Heading({ lead, rest }: { lead: string; rest?: string }) {
  return (
    <h2 className="display max-w-[30ch] text-[34px] leading-[1.08] sm:text-[46px]">
      {lead}
      {rest ? <span className="text-muted"> {rest}</span> : null}
    </h2>
  );
}
