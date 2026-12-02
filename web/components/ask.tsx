"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { type Address, isAddress } from "viem";
import { type Verdict, ask, personTag } from "@/lib/chain";
import { Pill, Slots, Stamp } from "./bits";

export function Ask({ budget }: { budget?: Address }) {
  const [value, setValue] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (!isAddress(v)) {
      setError("That is not a Celo address.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      setVerdict(await ask(v, budget));
    } catch {
      setError("Celo did not answer. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="ask">
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Paste any Celo address"
          spellCheck={false}
          className="num min-w-0 flex-1 rounded-full border border-rule bg-stock px-4 py-2.5 text-[13.5px] outline-none placeholder:text-muted/70 focus:border-person"
        />
        <button
          disabled={busy}
          className="rounded-full border border-ink px-4 text-[14px] font-medium transition-colors hover:bg-ink hover:text-stock disabled:opacity-50"
        >
          {busy ? "Asking…" : "Would it pay?"}
        </button>
      </form>
      {error ? <p className="mt-2 text-[13px] text-refused">{error}</p> : null}
      <AnimatePresence mode="wait">
        {verdict ? (
          <motion.div
            key={verdict.address + verdict.kind}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="panel mt-3 flex items-start justify-between gap-4 p-4"
          >
            <Explain v={verdict} />
            <Stamp kind={verdict.kind === "person" || verdict.kind === "service" ? (full(verdict) ? "refused" : "paid") : "refused"} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function full(v: Verdict) {
  return (v.kind === "person" || v.kind === "service") && v.limit !== undefined && v.used !== undefined && v.used >= v.limit;
}

function Explain({ v }: { v: Verdict }) {
  if (v.kind === "nobody")
    return (
      <p className="text-[14px] leading-6">
        No verified person stands behind <Pill address={v.address} tone="refused" />. A budget would refuse it inside the
        token transfer, whatever the agent was told.
      </p>
    );
  if (v.kind === "lapsed")
    return (
      <p className="text-[14px] leading-6">
        <Pill address={v.address} /> belongs to Self agent <span className="num">#{v.agent.id}</span>, but its proof has
        lapsed or been revoked. Refused until it is renewed.
      </p>
    );
  if (v.kind === "service")
    return (
      <p className="text-[14px] leading-6">
        A named service on this budget. <span className="num">{v.used}</span> of <span className="num">{v.limit}</span>{" "}
        payments used today. <Slots used={v.used} limit={v.limit} tone="service" />
      </p>
    );
  return (
    <div className="text-[14px] leading-6">
      <p>
        A verified person, <span className="num text-person">#{personTag(v.agent.nullifier)}</span>, through Self agent{" "}
        <span className="num">#{v.agent.id}</span>.
        {v.siblings.length > 1 ? (
          <>
            {" "}
            They hold <span className="num">{v.siblings.length}</span> agents, and all of them share one daily limit.
          </>
        ) : null}
      </p>
      {v.limit !== undefined && v.used !== undefined ? (
        <p className="mt-1.5 flex items-center gap-2">
          <Slots used={v.used} limit={v.limit} /> <span className="num text-[12.5px] text-muted">{v.used} of {v.limit} today</span>
        </p>
      ) : null}
    </div>
  );
}
