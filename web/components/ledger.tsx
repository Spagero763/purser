"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { type Address, formatUnits } from "viem";
import { type Agent, BUDGET, FIRST_BUDGET, TOKENS, budgetAbi, client, erc20Abi, explorer, loadAgents, personTag, today } from "@/lib/chain";
import { type Entry, loadLedger } from "@/lib/ledger";
import { Pill, Slots, Stamp } from "./bits";

type State = {
  balances: { symbol: string; amount: string }[];
  perPerson: number;
  unit: string;
  paused: boolean;
  entries: (Entry & { earlier?: boolean })[];
  people: { tag: string; nullifier: bigint; used: number; agents: Agent[] }[];
};

export function useBudget(budget?: Address, earlier?: Address) {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!budget) return;
    let stop = false;
    async function load() {
      try {
        const [agents, own, before, perPerson, paused, rule, ...balances] = await Promise.all([
          loadAgents(),
          loadLedger(budget!).catch(() => [] as Entry[]),
          earlier ? loadLedger(earlier).catch(() => [] as Entry[]) : Promise.resolve([] as Entry[]),
          client.readContract({ address: budget!, abi: budgetAbi, functionName: "slotsPerHuman" }),
          client.readContract({ address: budget!, abi: budgetAbi, functionName: "paused" }),
          client.readContract({ address: budget!, abi: budgetAbi, functionName: "rule", args: [TOKENS[0].address] }),
          ...TOKENS.map((t) => client.readContract({ address: t.address, abi: erc20Abi, functionName: "balanceOf", args: [budget!] })),
        ]);

        const entries: (Entry & { earlier?: boolean })[] = [...own, ...before.map((e) => ({ ...e, earlier: true }))].sort((a, b) => b.time - a.time);
        const dayStart = Number(today()) * 86400 * 1000;
        const byPerson = new Map<bigint, Agent[]>();
        for (const e of entries) {
          if (e.kind !== "paid" || e.earlier || e.time < dayStart) continue;
          const lower = e.counterparty.toLowerCase();
          const agent = agents.find((a) => a.owner.toLowerCase() === lower || a.key.toLowerCase() === lower);
          if (agent && agent.nullifier !== 0n) byPerson.set(agent.nullifier, agents.filter((a) => a.nullifier === agent.nullifier));
        }
        const people = await Promise.all(
          [...byPerson].map(async ([nullifier, list]) => ({
            tag: personTag(nullifier),
            nullifier,
            agents: list,
            used: Number(
              await client.readContract({
                address: budget!,
                abi: budgetAbi,
                functionName: "nextSlot",
                args: [TOKENS[0].address, nullifier, today()],
              }),
            ),
          })),
        );

        if (!stop)
          setState({
            balances: TOKENS.map((t, i) => ({ symbol: t.symbol, amount: formatUnits(balances[i] as bigint, t.decimals) })),
            perPerson,
            unit: formatUnits(rule[1], 6),
            paused,
            entries,
            people,
          });
      } catch {
        if (!stop) setError(true);
      }
    }
    load();
    const t = setInterval(load, 15000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [budget]);

  return { state, error };
}

export function Live() {
  return (
    <section id="live" className="border-t border-rule py-28">
      <div className="shell">
        <p className="eyebrow mb-4">Live</p>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 className="display max-w-[20ch] text-[34px] leading-[1.08] sm:text-[46px]">
            A real budget on Celo.<span className="text-muted"> Every line here is on chain.</span>
          </h2>
          {BUDGET ? <Pill address={BUDGET} label="budget" /> : null}
        </div>
        <BudgetView budget={BUDGET} earlier={FIRST_BUDGET} />
      </div>
    </section>
  );
}

export function BudgetView({ budget, earlier }: { budget?: Address; earlier?: Address }) {
  const { state, error } = useBudget(budget, earlier);
  return (
    <>
        {!budget ? (
          <div className="panel ruled mt-12 px-[62px] py-10">
            <p className="max-w-[60ch] text-[15.5px] leading-7">
              The first budget is being opened on mainnet. When it pays its first person, its ledger appears here, read
              straight from the chain every fifteen seconds.
            </p>
          </div>
        ) : !state ? (
          <p className="num mt-12 text-[13px] text-muted">{error ? "Celo did not answer. Refresh to try again." : "reading the budget…"}</p>
        ) : (
          <div className="mt-12 grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-6">
              <div className="panel p-6">
                <p className="text-[13px] text-muted">Held by the budget</p>
                {state.balances.map((b) => (
                  <p key={b.symbol} className="num mt-1 text-[28px]">
                    {Number(b.amount).toFixed(2)} <span className="text-[14px] text-muted">{b.symbol}</span>
                  </p>
                ))}
                <p className="num mt-4 text-[12.5px] text-muted">
                  {state.unit} a payment · {state.perPerson} a person a day{state.paused ? " · paused" : ""}
                </p>
              </div>
              <div className="panel p-6">
                <p className="text-[13px] text-muted">People paid today</p>
                {state.people.length === 0 ? (
                  <p className="mt-2 text-[14px]">Nobody yet today.</p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {state.people.map((p) => (
                      <li key={p.tag} className="flex items-center justify-between gap-3">
                        <span className="num text-[13px] text-person">
                          #{p.tag} <span className="text-muted">· {p.agents.length} agent{p.agents.length > 1 ? "s" : ""}</span>
                        </span>
                        <Slots used={p.used} limit={state.perPerson} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="border-b border-rule px-5 py-3 text-[14px] font-medium">Ledger</div>
              <ul className="ruled min-h-[352px]">
                {state.entries.length === 0 ? (
                  <li className="flex h-[44px] items-center pl-[62px] text-[14px] text-muted">No entries yet.</li>
                ) : (
                  state.entries.slice(0, 12).map((e, i) => (
                    <motion.li
                      key={e.hash + i}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="grid h-[44px] grid-cols-[46px_1fr_auto] items-center pr-4"
                    >
                      <span className="num text-center text-[11px] text-muted">{String(i + 1).padStart(2, "0")}</span>
                      <span className="flex min-w-0 items-center gap-2 pl-4">
                        <Pill address={e.counterparty} tone={e.kind === "paid" ? "person" : "ink"} />
                        <a href={explorer("tx", e.hash)} target="_blank" rel="noreferrer" className="num truncate text-[12px] text-muted">
                          {e.kind === "fed" ? "topped up" : e.kind === "out" ? "withdrawn" : "paid"}
                          {e.earlier ? " · first budget" : ""} · {when(e.time)}
                        </a>
                      </span>
                      <span className="flex items-center gap-3">
                        <span className="num text-[13px]">
                          {e.kind === "fed" ? "+" : "−"}
                          {e.amount.toFixed(2)} {e.symbol}
                        </span>
                        {e.kind === "paid" ? <Stamp kind="paid" small /> : <span className="w-[54px]" />}
                      </span>
                    </motion.li>
                  ))
                )}
              </ul>
            </div>
          </div>
        )}
    </>
  );
}

function when(t: number) {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return new Date(t).toISOString().slice(0, 10);
}

