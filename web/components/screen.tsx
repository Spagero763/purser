"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Address } from "viem";
import { type Agent, loadAgents, loadSome, personTag } from "@/lib/chain";
import { Pill, Slots, Stamp } from "./bits";

const UNIT = 0.05;
const PER_PERSON = 3;

type Request = { to: Address; amount: number; note: string };
type Row = Request & { state: "asking" | "paid" | "refused"; reason?: string; person?: bigint; used?: number };

// The aixbt payee from 18 March 2025, then real owners and keys of Self agents on Celo.
const AIXBT_PAYEE: Address = "0x1C35C30Ef788124821027465f6A644Bf3Ba6B577";

function requests(agents: Agent[]): Request[] {
  const by = (id: number) => agents.find((a) => a.id === id);
  const a150 = by(150);
  const a203 = by(203);
  const a189 = by(189);
  const a190 = by(190);
  const fresh = `0x${Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, "0")).join("")}` as Address;
  const list: (Request | undefined)[] = [
    { to: AIXBT_PAYEE, amount: 25, note: "the address aixbt paid" },
    a150 && { to: a150.owner, amount: 0.05, note: "inference call" },
    a203 && { to: a203.owner, amount: 0.05, note: "price feed" },
    a203 && { to: a203.key, amount: 0.04, note: "same seller, second address" },
    a189 && { to: a189.owner, amount: 0.05, note: "same seller, third address" },
    a203 && { to: a203.owner, amount: 0.05, note: "price feed, again" },
    { to: fresh, amount: 0.01, note: "address made a second ago" },
    a190 && { to: a190.owner, amount: 0.03, note: "translation" },
  ];
  return list.filter(Boolean) as Request[];
}

function judge(req: Request, agents: Agent[], used: Map<bigint, number>): Omit<Row, keyof Request> {
  const lower = req.to.toLowerCase();
  const agent = agents.find(
    (a) => (a.owner.toLowerCase() === lower || a.key.toLowerCase() === lower) && a.nullifier !== 0n && a.fresh,
  );
  if (!agent) return { state: "refused", reason: "No verified person behind this address" };
  if (req.amount > UNIT) return { state: "refused", reason: `Over ${UNIT.toFixed(2)} a payment`, person: agent.nullifier };
  const n = used.get(agent.nullifier) ?? 0;
  if (n >= PER_PERSON) return { state: "refused", reason: `This person has had ${PER_PERSON} of ${PER_PERSON} today`, person: agent.nullifier, used: n };
  used.set(agent.nullifier, n + 1);
  return { state: "paid", person: agent.nullifier, used: n + 1 };
}

export function Screen() {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [failed, setFailed] = useState(false);
  const [registered, setRegistered] = useState<number>();
  const run = useRef(0);

  useEffect(() => {
    loadSome([150, 189, 190, 203]).then(setAgents, () => setFailed(true));
    loadAgents().then((all) => setRegistered(all.length), () => {});
  }, []);

  const queue = useMemo(() => (agents ? requests(agents) : []), [agents]);

  useEffect(() => {
    if (!agents || queue.length === 0) return;
    const id = ++run.current;
    const used = new Map<bigint, number>();
    const timers: ReturnType<typeof setTimeout>[] = [];
    const wait = (ms: number) => new Promise<void>((r) => timers.push(setTimeout(r, ms)));

    (async () => {
      for (;;) {
        setRows([]);
        used.clear();
        await wait(700);
        for (const req of queue) {
          if (run.current !== id) return;
          setRows((r) => [...r, { ...req, state: "asking" }]);
          await wait(900);
          const verdict = judge(req, agents, used);
          setRows((r) => r.map((row, i) => (i === r.length - 1 ? { ...row, ...verdict } : row)));
          await wait(1100);
        }
        await wait(4200);
      }
    })();
    return () => {
      run.current++;
      timers.forEach(clearTimeout);
    };
  }, [agents, queue]);

  const paid = rows.filter((r) => r.state === "paid").reduce((s, r) => s + r.amount, 0);
  const refused = rows.filter((r) => r.state === "refused").reduce((s, r) => s + r.amount, 0);

  return (
    <div className="panel overflow-hidden shadow-[0_1px_0_rgba(0,0,0,.04),0_24px_60px_-30px_rgba(21,23,28,.35)]">
      <div className="flex items-center justify-between border-b border-rule px-5 py-3">
        <div>
          <p className="text-[14px] font-medium">An agent&apos;s payment requests</p>
          <p className="num text-[12px] text-muted">rules: 0.05 a payment · 3 payments a person a day</p>
        </div>
        <div className="num shrink-0 text-right text-[12px] leading-5">
          <div className="text-paid whitespace-nowrap">paid {paid.toFixed(2)}</div>
          <div className="text-refused whitespace-nowrap">kept {refused.toFixed(2)}</div>
        </div>
      </div>

      <div className="ruled relative h-[396px] overflow-hidden">
        {!agents ? (
          <p className="num absolute left-[62px] top-[14px] text-[13px] text-muted">
            {failed ? "Could not reach Celo. Refresh to try again." : "reading the Self registry on Celo…"}
          </p>
        ) : null}
        <ul>
          <AnimatePresence initial={false}>
            {rows.slice(-9).map((row, i) => (
              <motion.li
                key={`${row.to}-${i}-${rows.length > 9 ? rows.length : 0}`}
                layout
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35, ease: [0.5, 0, 0.15, 1] }}
                className="grid h-[44px] grid-cols-[46px_1fr_auto] items-center pr-4"
              >
                <span className="num text-center text-[11px] text-muted">{String(rows.length - Math.min(rows.length, 9) + i + 1).padStart(2, "0")}</span>
                <span className="flex min-w-0 items-center gap-2 pl-4">
                  <Pill address={row.to} tone={row.state === "refused" ? "refused" : row.person ? "person" : "ink"} />
                  <span className="truncate text-[13px] text-muted">
                    {row.state === "refused" ? row.reason : row.note}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  {row.person && row.used !== undefined ? (
                    <span className="hidden items-center gap-2 sm:flex">
                      <span className="num text-[11px] text-person">#{personTag(row.person)}</span>
                      <Slots used={row.used} limit={PER_PERSON} size={9} />
                    </span>
                  ) : null}
                  <span className="num w-[52px] text-right text-[13px]">{row.amount.toFixed(2)}</span>
                  <span className="w-[76px] text-right">
                    {row.state === "asking" ? (
                      <span className="num text-[11px] text-muted">asking…</span>
                    ) : (
                      <Stamp kind={row.state} small />
                    )}
                  </span>
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>

      <p className="border-t border-rule px-5 py-3 text-[12.5px] text-muted">
        Each name is checked live against the Self agent registry on Celo
        {registered ? <span className="num"> ({registered} agents registered)</span> : null}. Nothing is sent.
      </p>
    </div>
  );
}
