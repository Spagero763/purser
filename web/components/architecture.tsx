"use client";

import { motion } from "motion/react";
import { Eyebrow, Heading } from "./bits";

type N = { id: string; x: number; y: number; title: string; sub: string; tone?: string };

const nodes: N[] = [
  { id: "owner", x: 110, y: 90, title: "You", sub: "Altana wallet" },
  { id: "keeper", x: 110, y: 290, title: "Top-up key", sub: "session: feed() only" },
  { id: "budget", x: 400, y: 190, title: "Budget", sub: "Purser contract", tone: "ink" },
  { id: "agent", x: 400, y: 380, title: "Your agent", sub: "spender key, holds nothing" },
  { id: "token", x: 690, y: 190, title: "USDC · USD₮", sub: "EIP-3009 token" },
  { id: "facilitator", x: 690, y: 380, title: "Facilitator", sub: "x402 on Celo" },
  { id: "seller", x: 690, y: 40, title: "Seller", sub: "Self agent, verified" },
  { id: "registry", x: 400, y: 30, title: "Self registry", sub: "one person, many agents", tone: "person" },
];

const edges: [string, string, string][] = [
  ["owner", "keeper", "grants, can revoke"],
  ["keeper", "budget", "feed, capped a day"],
  ["agent", "facilitator", "signed payment"],
  ["facilitator", "token", "submits"],
  ["token", "budget", "asks"],
  ["budget", "registry", "reads"],
  ["token", "seller", "pays"],
];

const at = (id: string) => nodes.find((n) => n.id === id)!;

export function Architecture() {
  return (
    <section className="border-t border-rule py-28">
      <div className="shell">
        <Eyebrow>Architecture and integration</Eyebrow>
        <Heading lead="Nobody holds the money but the budget." rest="Your agent signs, the token asks, the registry answers." />

        <div className="panel mt-12 overflow-x-auto p-4">
          <svg viewBox="0 0 800 440" className="min-w-[640px]">
            {edges.map(([a, b, label], i) => {
              const A = at(a);
              const B = at(b);
              const mx = (A.x + B.x) / 2;
              const my = (A.y + B.y) / 2;
              return (
                <g key={a + b}>
                  <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="var(--rule)" strokeWidth={1.5} />
                  <motion.circle
                    r={4}
                    fill={b === "registry" || a === "registry" ? "var(--person)" : "var(--ink)"}
                    initial={{ cx: A.x, cy: A.y }}
                    animate={{ cx: [A.x, B.x], cy: [A.y, B.y], opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 1.6, delay: i * 0.45, repeat: Infinity, repeatDelay: 1.6, ease: "easeInOut" }}
                  />
                  <text x={mx} y={my - 8} textAnchor="middle" fontSize={11} className="num" fill="var(--muted)">
                    {label}
                  </text>
                </g>
              );
            })}
            {nodes.map((n) => (
              <g key={n.id}>
                <rect
                  x={n.x - 78}
                  y={n.y - 24}
                  width={156}
                  height={48}
                  rx={9}
                  fill="var(--stock)"
                  stroke={n.tone === "person" ? "var(--person)" : n.tone === "ink" ? "var(--ink)" : "var(--rule)"}
                  strokeWidth={n.tone === "ink" ? 2 : 1.2}
                />
                <text x={n.x} y={n.y - 3} textAnchor="middle" fontSize={13.5} fill="var(--ink)" fontWeight={500}>
                  {n.title}
                </text>
                <text x={n.x} y={n.y + 14} textAnchor="middle" fontSize={10.5} className="num" fill="var(--muted)">
                  {n.sub}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <div className="mt-10 grid gap-8 sm:grid-cols-3">
          <Fact title="Self Agent ID decides who is paid">
            The registry is read inside every transfer. An agent that is not backed by a person is turned away by the
            token, and every agent of one person shares that person&apos;s day.
          </Fact>
          <Fact title="Altana decides how much comes in">
            You top the budget up from your Altana wallet through a session key that can only call feed, capped per day,
            and revoked in one transaction.
          </Fact>
          <Fact title="x402 stays exactly as it is">
            Sellers keep their 402 responses and Celo&apos;s facilitator settles as usual. Only the payer changes: the
            budget instead of a hot key.
          </Fact>
        </div>
      </div>
    </section>
  );
}

function Fact({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-[16px] font-medium">{title}</h3>
      <p className="mt-2 text-[15px] leading-7 text-ink/75">{children}</p>
    </div>
  );
}
