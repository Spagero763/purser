"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Eyebrow, Heading, Slots } from "./bits";

const screens = [
  { step: "Connect", title: "Connect the wallet that will own it", body: "MetaMask or any Celo wallet. It pays a few cents of gas; nothing else is asked." },
  { step: "Rules", title: "Set the rules", body: "Most for one payment, and how many payments one person may receive a day across all their agents." },
  { step: "Agent", title: "Name your agent's key", body: "The address your agent signs with. It never holds money, so it can live on a server." },
  { step: "Fund", title: "Put in what it may spend", body: "Three signatures in all: open the budget with its rules, allow it to take, then fund it." },
  { step: "Done", title: "Your agent pays through the budget", body: "" },
];

export function Phone() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % screens.length), 2600);
    return () => clearInterval(t);
  }, []);

  return (
    <section id="setup" className="border-t border-rule py-28">
      <div className="shell grid items-center gap-14 lg:grid-cols-[1fr_auto]">
        <div>
          <Eyebrow>Set up on your phone</Eyebrow>
          <Heading lead="Three signatures, about two minutes." rest="Owner, rules, agent, money." />
          <ol className="mt-10 space-y-4">
            {screens.slice(0, 4).map((s, k) => (
              <li key={s.step} className="flex gap-4">
                <span className={`num mt-0.5 text-[13px] ${k === i ? "text-ink" : "text-muted"}`}>0{k + 1}</span>
                <div>
                  <p className={`text-[16px] ${k === i ? "font-medium" : ""}`}>{s.title}</p>
                  {k === i && s.body ? <p className="mt-1 text-[14.5px] leading-6 text-muted">{s.body}</p> : null}
                </div>
              </li>
            ))}
          </ol>
          <Link
            href="/new"
            className="mt-10 inline-block rounded-full bg-ink px-5 py-3 text-[15px] font-medium text-stock no-underline"
          >
            Open a budget
          </Link>
        </div>

        <div className="mx-auto w-[300px] rounded-[44px] border border-ink/80 bg-ink p-[10px] shadow-[0_40px_80px_-40px_rgba(21,23,28,.6)]">
          <div className="relative h-[600px] overflow-hidden rounded-[35px] bg-paper">
            <div className="flex items-center justify-between px-6 pt-4 text-[11px] text-muted">
              <span className="num">9:41</span>
              <span className="h-[22px] w-[90px] rounded-full bg-ink" />
              <span className="num">Celo</span>
            </div>
            <div className="px-5 pt-6">
              <div className="mb-5 flex gap-1">
                {screens.map((_, k) => (
                  <span key={k} className={`h-[3px] flex-1 rounded-full ${k <= i ? "bg-ink" : "bg-rule"}`} />
                ))}
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.35, ease: [0.5, 0, 0.15, 1] }}
                >
                  <p className="num text-[11px] text-muted">{screens[i].step.toUpperCase()}</p>
                  <p className="display mt-1 text-[22px] leading-tight">{screens[i].title}</p>
                  <Screen i={i} />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Field({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="mt-3 rounded-xl border border-rule bg-stock px-3.5 py-2.5">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={`num text-[15px] ${tone ?? ""}`}>{value}</p>
    </div>
  );
}

function Screen({ i }: { i: number }) {
  if (i === 0)
    return (
      <div className="mt-6 space-y-2">
        {["MetaMask", "Valora", "Any wallet on this phone"].map((w, k) => (
          <div key={w} className={`rounded-xl border px-4 py-3 text-[14px] ${k === 0 ? "border-ink bg-stock" : "border-rule"}`}>
            {w}
          </div>
        ))}
      </div>
    );
  if (i === 1)
    return (
      <div className="mt-4">
        <Field label="Most for one payment" value="0.05 USDC" />
        <Field label="Payments a person a day" value="3" />
        <div className="mt-2 flex justify-end">
          <Slots used={0} limit={3} />
        </div>
        <Field label="Pay with" value="USDC · USD₮" />
      </div>
    );
  if (i === 2)
    return (
      <div className="mt-4">
        <Field label="Agent key" value="the address your agent signs with" tone="text-muted text-[13px]" />
        <p className="mt-3 text-[12.5px] leading-5 text-muted">Add more keys later, or remove one in a single tap.</p>
      </div>
    );
  if (i === 3)
    return (
      <div className="mt-4">
        <Field label="Put in now" value="0.50 USDC" />
        <Field label="Most it may take in a day" value="1.00 USDC" />
        <p className="mt-3 text-[12.5px] leading-5 text-muted">Two signatures: allow the budget to take it, then take it.</p>
      </div>
    );
  return (
    <div className="mt-4">
      <div className="rounded-xl border border-paid/40 bg-paid-soft/50 px-3.5 py-3">
        <p className="text-[12px] text-paid">Budget open</p>
        <p className="text-[14px]">its address, and its own page</p>
      </div>
      <p className="mt-4 text-[12.5px] text-muted">Give your agent one line:</p>
      <pre className="num mt-2 overflow-hidden rounded-xl bg-ink px-3 py-3 text-[11px] leading-5 text-stock">
        {`fetch = wrapFetch(fetch, {\n  purser: budget,\n  account: agentKey })`}
      </pre>
    </div>
  );
}
