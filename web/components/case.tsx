"use client";

import { motion, useMotionValueEvent, useScroll } from "motion/react";
import { useRef, useState } from "react";
import { Eyebrow } from "./bits";

const stages = [
  {
    when: "18 March 2025, 01:58 UTC",
    title: "Two replies reach the queue.",
    body: "Someone got into aixbt's dashboard and queued two replies. The agent had a tipping feature and a wallet holding 55.5 ETH.",
  },
  {
    when: "One transaction",
    title: "The whole balance goes to one stranger.",
    body: "55.5 ETH, about $100,000, to an address Basescan now labels Fake_Phishing970441. The team says the breach was in the dashboard, not the model. The payment path trusted whatever reached it.",
  },
  {
    when: "The usual fix",
    title: "A limit per address does not hold.",
    body: "Cap each address at 1 ETH and the same person opens 56 addresses. Every payment is under the limit, and the wallet still empties. Addresses cost nothing.",
  },
  {
    when: "Purser asks who",
    title: "No person, no payment.",
    body: "The budget is the payer. The token asks it about every transfer, and it answers no when no verified person stands behind the address. None of the 56 has one, so nothing leaves.",
  },
  {
    when: "Even if he verifies",
    title: "One person, one daily allowance.",
    body: "Say he proves a passport and registers all 56 as his agents. They fold into one person, and that person gets three payments of 0.05 today. A second passport is a second person, not a free address.",
  },
];

const AGENT = { x: 130, y: 230 };
const ONE = { x: 640, y: 230 };
const GATE = 400;

const grid = Array.from({ length: 56 }, (_, i) => ({ x: 540 + (i % 8) * 28, y: 92 + Math.floor(i / 8) * 40 + (i % 2) * 6 }));

export function Case() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [stage, setStage] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (p) => setStage(Math.min(stages.length - 1, Math.floor(p * stages.length))));

  const balance = ["55.50", "0.00", "0.00", "55.50", "55.35"][stage];
  const s = stages[stage];

  return (
    <section id="case" ref={ref} className="relative" style={{ height: `${stages.length * 85}vh` }}>
      <div className="sticky top-16 flex h-[calc(100vh-4rem)] items-center">
        <div className="shell grid items-center gap-10 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <Eyebrow>The case</Eyebrow>
            <div className="mb-6 flex gap-1.5">
              {stages.map((_, i) => (
                <span key={i} className={`h-[3px] w-8 rounded-full transition-colors ${i <= stage ? "bg-ink" : "bg-rule"}`} />
              ))}
            </div>
            <motion.div key={stage} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <p className="num text-[13px] text-muted">{s.when}</p>
              <h2 className="display mt-2 text-[34px] leading-[1.08] sm:text-[42px]">{s.title}</h2>
              <p className="mt-4 max-w-[46ch] text-[16.5px] leading-7 text-ink/85">{s.body}</p>
              {stage === 1 ? (
                <a
                  className="num mt-4 inline-block text-[13px]"
                  href="https://basescan.org/tx/0xddf07a87ec863b45fc91ea519acc7b6c318a6fdd49968d9a17aba8a0e135ee2a"
                  target="_blank"
                  rel="noreferrer"
                >
                  the transaction on Basescan
                </a>
              ) : null}
            </motion.div>
          </div>

          <div className="panel ruled relative aspect-[800/460] w-full overflow-hidden">
            <svg viewBox="0 0 800 460" className="absolute inset-0 h-full w-full">
              <motion.g animate={{ opacity: stage >= 3 ? 1 : 0 }}>
                <line x1={GATE} y1={40} x2={GATE} y2={420} stroke="var(--ink)" strokeWidth={3} />
                <text x={GATE} y={30} textAnchor="middle" className="num" fontSize={15} fill="var(--ink)">
                  budget
                </text>
              </motion.g>

              <Flow stage={stage} />

              <g>
                <circle cx={AGENT.x} cy={AGENT.y} r={68} fill="var(--stock)" stroke="var(--ink)" strokeWidth={1.5} />
                <text x={AGENT.x} y={AGENT.y - 14} textAnchor="middle" fontSize={13.5} fill="var(--muted)" className="num">
                  agent wallet
                </text>
                <text x={AGENT.x} y={AGENT.y + 16} textAnchor="middle" fontSize={26} className="num" fill="var(--ink)">
                  {balance}
                </text>
                <text x={AGENT.x} y={AGENT.y + 34} textAnchor="middle" fontSize={13.5} className="num" fill="var(--muted)">
                  ETH
                </text>
              </g>

              <motion.g animate={{ opacity: stage === 0 ? 1 : 0, y: stage === 0 ? 0 : -10 }}>
                <rect x={46} y={80} width={210} height={58} rx={8} fill="var(--stock)" stroke="var(--rule)" />
                <text x={62} y={104} fontSize={15} className="num" fill="var(--ink)">
                  queued reply
                </text>
                <text x={62} y={126} fontSize={15} fill="var(--muted)">
                  &quot;tip this address&quot;
                </text>
              </motion.g>

              <motion.g animate={{ opacity: stage === 1 ? 1 : 0 }}>
                <circle cx={ONE.x} cy={ONE.y} r={13} fill="var(--refused)" />
                <text x={ONE.x} y={ONE.y + 34} textAnchor="middle" fontSize={15} className="num" fill="var(--ink)">
                  0x1C35…B577
                </text>
                <text x={ONE.x} y={ONE.y + 52} textAnchor="middle" fontSize={13.5} fill="var(--muted)">
                  Fake_Phishing970441
                </text>
              </motion.g>

              {grid.map((g, i) => {
                const fold = stage === 4;
                return (
                  <motion.circle
                    key={i}
                    initial={false}
                    animate={{
                      cx: fold ? ONE.x : g.x,
                      cy: fold ? ONE.y : g.y,
                      opacity: stage >= 2 ? (fold ? (i === 0 ? 1 : 0) : 1) : 0,
                      r: fold ? 13 : 6,
                      fill: stage === 2 ? "var(--refused)" : stage === 3 ? "var(--stock)" : "var(--person)",
                      stroke: stage === 3 ? "var(--refused)" : "rgba(0,0,0,0)",
                    }}
                    transition={{ duration: 0.7, delay: fold ? (i % 8) * 0.02 : (i % 8) * 0.015, ease: [0.5, 0, 0.15, 1] }}
                    strokeWidth={1.5}
                  />
                );
              })}

              <motion.g animate={{ opacity: stage === 3 ? 1 : 0 }}>
                <text x={652} y={426} textAnchor="middle" fontSize={15} className="num" fill="var(--refused)">
                  56 addresses · 0 people · 0 paid
                </text>
              </motion.g>
              <motion.g animate={{ opacity: stage === 2 ? 1 : 0 }}>
                <text x={652} y={426} textAnchor="middle" fontSize={15} className="num" fill="var(--refused)">
                  56 addresses × 0.99 ETH, each under the limit
                </text>
              </motion.g>

              <motion.g animate={{ opacity: stage === 4 ? 1 : 0 }}>
                <text x={ONE.x} y={ONE.y - 30} textAnchor="middle" fontSize={15} className="num" fill="var(--person)">
                  one verified person, 56 agents
                </text>
                {[0, 1, 2, 3].map((k) => (
                  <motion.circle
                    key={k}
                    cx={ONE.x - 42 + k * 28}
                    cy={ONE.y + 42}
                    r={8}
                    initial={false}
                    animate={{ fill: stage === 4 && k < 3 ? "var(--person)" : "var(--stock)" }}
                    transition={{ delay: stage === 4 ? 0.6 + k * 0.35 : 0 }}
                    stroke={k < 3 ? "var(--person)" : "var(--refused)"}
                    strokeWidth={1.5}
                  />
                ))}
                <motion.path
                  d={`M${ONE.x + 36} ${ONE.y + 36} l12 12`}
                  stroke="var(--refused)"
                  strokeWidth={2}
                  initial={false}
                  animate={{ pathLength: stage === 4 ? 1 : 0 }}
                  transition={{ delay: 1.8 }}
                />
                <text x={ONE.x} y={ONE.y + 78} textAnchor="middle" fontSize={15} className="num" fill="var(--ink)">
                  3 × 0.05 today, the 4th refused
                </text>
              </motion.g>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}

function Flow({ stage }: { stage: number }) {
  const dots = Array.from({ length: 10 });
  if (stage === 0) return null;
  return (
    <g>
      {dots.map((_, i) => {
        const target = stage === 1 ? ONE : grid[(i * 7) % grid.length];
        const blocked = stage >= 3;
        const endX = blocked ? GATE - 8 : target.x;
        const endY = blocked ? AGENT.y + (i - 5) * 18 : target.y;
        return (
          <motion.circle
            key={`${stage}-${i}`}
            r={3.5}
            fill={blocked ? "var(--refused)" : "var(--ink)"}
            initial={{ cx: AGENT.x + 68, cy: AGENT.y, opacity: 0 }}
            animate={{
              cx: blocked ? [AGENT.x + 68, endX, AGENT.x + 60] : [AGENT.x + 68, endX],
              cy: blocked ? [AGENT.y, endY, AGENT.y] : [AGENT.y, endY],
              opacity: blocked ? [0, 1, 0] : [0, 1, 0],
            }}
            transition={{ duration: blocked ? 1.6 : 1.1, delay: i * 0.18, repeat: stage === 4 ? 0 : Infinity, repeatDelay: 0.6, ease: "easeInOut" }}
          />
        );
      })}
    </g>
  );
}
