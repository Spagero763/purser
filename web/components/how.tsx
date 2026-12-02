"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Eyebrow, Heading, Slots } from "./bits";

const checks = [
  {
    q: "Did your agent sign this?",
    a: "The signature must come from a key you listed as a spender. Lose the key and you remove it in one transaction; the money never sat on it.",
    code: "spender[recover(digest, sig)]",
  },
  {
    q: "Is a person behind the payee?",
    a: "The budget reads the Self agent registry: the payee must be an agent, or its owner, backed by a fresh passport proof. Every agent of one person reports the same person.",
    code: "registry.getHumanNullifier(agentId)",
  },
  {
    q: "How much has that person had today?",
    a: "Each payment uses one of the person's slots for the day, and the slot is written into the token's own nonce. A used nonce cannot be used twice, so the token keeps the count for us.",
    code: "nonce = hash(day, person, slot)",
  },
];

export function How() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => (s + 1) % 6), 1500);
    return () => clearInterval(t);
  }, []);

  const lit = (i: number) => step >= i + 1 && step <= 4;
  const moved = step === 5 || step === 4;

  return (
    <section id="how" className="border-t border-rule py-28">
      <div className="shell">
        <Eyebrow>How it works</Eyebrow>
        <Heading lead="The token asks the budget." rest="Three questions, answered in one read, before any money moves." />

        <div className="mt-14 grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="panel p-4 sm:p-8">
            <div className="flex items-center justify-between gap-1 sm:gap-3">
              <Node label="your agent" sub="signs one payment" active={step === 0} />
              <Wire on={step >= 0} />
              <Node label="USDC on Celo" sub="asks before moving" active={step >= 1 && step <= 3} />
              <Wire on={step >= 1} back={step >= 1 && step <= 3} />
              <Node label="the budget" sub="answers yes or no" active={step >= 1 && step <= 3} strong />
            </div>

            <ol className="mt-8 space-y-3">
              {checks.map((c, i) => (
                <li key={c.q} className="flex items-center gap-3">
                  <motion.span
                    animate={{
                      backgroundColor: lit(i) ? "var(--paid)" : "var(--stock)",
                      borderColor: lit(i) ? "var(--paid)" : "var(--rule)",
                    }}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[12px] text-stock"
                  >
                    {lit(i) ? "✓" : ""}
                  </motion.span>
                  <span className="text-[15px]">{c.q}</span>
                  <span className="num ml-auto hidden text-[12px] text-muted sm:block">{c.code}</span>
                </li>
              ))}
            </ol>

            <div className="mt-8 flex items-center justify-between rounded-lg border border-dashed border-rule px-4 py-3">
              <span className="text-[14px] text-muted">The payee&apos;s day</span>
              <Slots used={moved ? 2 : 1} limit={3} />
              <motion.span
                animate={{ opacity: moved ? 1 : 0.25 }}
                className="num text-[13px] text-paid"
              >
                0.05 USDC moved
              </motion.span>
            </div>
          </div>

          <div className="space-y-8">
            {checks.map((c, i) => (
              <div key={c.q}>
                <p className="num text-[12px] text-muted">0{i + 1}</p>
                <h3 className="display mt-1 text-[24px] leading-tight">{c.q}</h3>
                <p className="mt-2 text-[15.5px] leading-7 text-ink/80">{c.a}</p>
              </div>
            ))}
            <p className="border-l-2 border-margin pl-4 text-[14.5px] leading-7 text-muted">
              The answer is a view call, so it writes nothing and costs the payer nothing extra. A refusal reverts the
              transfer itself: there is no second step for an agent to skip.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Node({ label, sub, active, strong }: { label: string; sub: string; active: boolean; strong?: boolean }) {
  return (
    <motion.div
      animate={{ borderColor: active ? "var(--ink)" : "var(--rule)", y: active ? -2 : 0 }}
      className={`min-w-0 flex-1 rounded-lg border bg-stock px-1.5 py-3 text-center sm:px-3 ${strong ? "border-2" : ""}`}
    >
      <p className="text-[13.5px] font-medium">{label}</p>
      <p className="num truncate text-[10.5px] text-muted">{sub}</p>
    </motion.div>
  );
}

function Wire({ on, back }: { on: boolean; back?: boolean }) {
  return (
    <div className="relative h-px w-3 shrink-0 bg-rule sm:w-12">
      {on ? (
        <motion.span
          key={String(back)}
          className="absolute -top-[3px] h-[7px] w-[7px] rounded-full bg-ink"
          initial={{ left: back ? "100%" : "0%" }}
          animate={{ left: back ? ["0%", "100%"] : ["0%", "100%"] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
        />
      ) : null}
    </div>
  );
}
