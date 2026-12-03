"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { type Address, type WalletClient, isAddress, parseEventLogs, parseUnits, toHex } from "viem";
import { Pill, Slots } from "@/components/bits";
import { Header } from "@/components/header";
import { FACTORY, TOKENS, budgetAbi, client, erc20Abi, explorer, factoryAbi } from "@/lib/chain";
import { connect, plain } from "@/lib/wallet";

type Step = { label: string; state: "waiting" | "signing" | "done" | "failed"; hash?: string };

const STEPS = ["Owner", "Rules", "Agent", "Money", "Open"] as const;

export default function NewBudget() {
  const [at, setAt] = useState(0);
  const [owner, setOwner] = useState<Address>();
  const [wallet, setWallet] = useState<WalletClient>();
  const [unit, setUnit] = useState("0.05");
  const [perPerson, setPerPerson] = useState(3);
  const [agent, setAgent] = useState("");
  const [seed, setSeed] = useState("0.50");
  const [perDay, setPerDay] = useState("1.00");
  const [steps, setSteps] = useState<Step[]>([]);
  const [budget, setBudget] = useState<Address>();
  const [error, setError] = useState<string | null>(null);

  async function onConnect() {
    setError(null);
    try {
      const c = await connect();
      setWallet(c.wallet);
      setOwner(c.account);
      setAt(1);
    } catch (e) {
      setError(plain(e));
    }
  }

  function mark(i: number, patch: Partial<Step>) {
    setSteps((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  }

  async function open() {
    if (!wallet || !owner || !FACTORY) return;
    setError(null);
    const usdc = TOKENS[0];
    const unitWei = parseUnits(unit, 6);
    const perDayWei = parseUnits(perDay, 6);
    const seedWei = parseUnits(seed || "0", 6);
    const ceiling = perDayWei * 3n;
    const plan: Step[] = [{ label: "Open the budget with your rules", state: "waiting" }];
    if (seedWei > 0n) plan.push({ label: `Allow it to take ${perDay} USDC a day`, state: "waiting" }, { label: `Put in ${seed} USDC`, state: "waiting" });
    setSteps(plan);
    setAt(4);

    try {
      mark(0, { state: "signing" });
      const hash = await wallet.writeContract({
        account: owner,
        chain: wallet.chain,
        address: FACTORY,
        abi: factoryAbi,
        functionName: "create",
        args: [
          owner,
          perPerson,
          600,
          [agent as Address],
          TOKENS.map((t) => ({ token: t.address, unit: unitWei, ceiling, feedPerDay: perDayWei })),
          toHex(crypto.getRandomValues(new Uint8Array(32))),
        ],
      });
      const receipt = await client.waitForTransactionReceipt({ hash });
      const [created] = parseEventLogs({ abi: factoryAbi, logs: receipt.logs, eventName: "Created" });
      const made = created.args.purser;
      setBudget(made);
      mark(0, { state: "done", hash });
      if (seedWei === 0n) return;

      mark(1, { state: "signing" });
      const approve = await wallet.writeContract({
        account: owner,
        chain: wallet.chain,
        address: usdc.address,
        abi: erc20Abi,
        functionName: "approve",
        args: [made, perDayWei],
      });
      await client.waitForTransactionReceipt({ hash: approve });
      mark(1, { state: "done", hash: approve });

      mark(2, { state: "signing" });
      const fed = await wallet.writeContract({
        account: owner,
        chain: wallet.chain,
        address: made,
        abi: budgetAbi,
        functionName: "feed",
        args: [usdc.address, seedWei],
      });
      await client.waitForTransactionReceipt({ hash: fed });
      mark(2, { state: "done", hash: fed });
    } catch (e) {
      setSteps((s) => s.map((x) => (x.state === "signing" ? { ...x, state: "failed" } : x)));
      setError(plain(e));
    }
  }

  const agentOk = isAddress(agent) && agent.toLowerCase() !== owner?.toLowerCase();
  const unitOk = Number(unit) > 0 && Number(unit) <= 1000;
  const moneyOk = Number(seed) >= 0 && Number(perDay) > 0 && Number(seed) <= Number(perDay);

  return (
    <>
      <Header />
      <main className="shell max-w-[620px] pb-28 pt-12">
        <p className="eyebrow mb-3">Open a budget</p>
        <div className="mb-10 flex gap-1.5">
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1">
              <span className={`block h-[3px] rounded-full ${i <= at ? "bg-ink" : "bg-rule"}`} />
              <span className={`num mt-2 block text-[11px] ${i === at ? "text-ink" : "text-muted"}`}>{s}</span>
            </div>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={at}
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.3, ease: [0.5, 0, 0.15, 1] }}
          >
            {at === 0 ? (
              <Card title="Connect the wallet that will own it" note="It can change the rules, add or remove agents, pause, and take the money back out. Nobody else can.">
                {!FACTORY ? (
                  <p className="text-[14px] text-refused">Budgets open here as soon as the factory is live on mainnet.</p>
                ) : (
                  <Primary onClick={onConnect}>Connect a wallet</Primary>
                )}
              </Card>
            ) : null}

            {at === 1 ? (
              <Card title="Set the rules" note="These hold inside the token transfer itself. Your agent cannot talk its way past them.">
                <Input label="Most for one payment" suffix="USDC or USD₮" value={unit} onChange={setUnit} />
                <div className="mt-5">
                  <p className="text-[13px] text-muted">Payments a person may receive in a day, across all their agents</p>
                  <div className="mt-2 flex items-center gap-4">
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={perPerson}
                      onChange={(e) => setPerPerson(Number(e.target.value))}
                      className="flex-1 accent-[var(--person)]"
                    />
                    <span className="num w-6 text-right text-[16px]">{perPerson}</span>
                  </div>
                  <div className="mt-2">
                    <Slots used={0} limit={perPerson} />
                  </div>
                </div>
                <Nav back={() => setAt(0)} next={() => setAt(2)} ok={unitOk} />
              </Card>
            ) : null}

            {at === 2 ? (
              <Card title="Name your agent's key" note="The address your agent signs payments with. It never holds money, so it can live on a server. Add more later.">
                <Input label="Agent key" value={agent} onChange={setAgent} mono placeholder="0x…" />
                {agent && !agentOk ? (
                  <p className="mt-2 text-[13px] text-refused">
                    {isAddress(agent) ? "Use a separate key for the agent, not the owner." : "That is not an address."}
                  </p>
                ) : null}
                <Nav back={() => setAt(1)} next={() => setAt(3)} ok={agentOk} />
              </Card>
            ) : null}

            {at === 3 ? (
              <Card title="Put in what it may spend" note="Your wallet allows the budget to take up to the daily amount, then the budget takes what you put in now.">
                <Input label="Put in now" suffix="USDC" value={seed} onChange={setSeed} />
                <div className="mt-4">
                  <Input label="Most it may take in a day" suffix="USDC" value={perDay} onChange={setPerDay} />
                </div>
                {!moneyOk ? <p className="mt-2 text-[13px] text-refused">Put in no more than the daily amount.</p> : null}
                <div className="mt-6 rounded-lg border border-dashed border-rule p-4 text-[14px] leading-6">
                  <p>
                    Owner <Pill address={owner!} />, agent <Pill address={agent} />
                  </p>
                  <p className="num mt-1 text-muted">
                    {unit} a payment · {perPerson} a person a day · {seed} in now
                  </p>
                </div>
                <Nav back={() => setAt(2)} next={open} ok={moneyOk} nextLabel="Open the budget" />
              </Card>
            ) : null}

            {at === 4 ? (
              <Card title={budget && steps.every((s) => s.state === "done") ? "Your budget is open" : "Opening the budget"}>
                <ol className="space-y-3">
                  {steps.map((s) => (
                    <li key={s.label} className="flex items-center gap-3 text-[15px]">
                      <span
                        className={`grid h-6 w-6 place-items-center rounded-full border text-[12px] ${
                          s.state === "done"
                            ? "border-paid bg-paid text-stock"
                            : s.state === "failed"
                              ? "border-refused text-refused"
                              : s.state === "signing"
                                ? "animate-pulse border-ink"
                                : "border-rule"
                        }`}
                      >
                        {s.state === "done" ? "✓" : s.state === "failed" ? "!" : ""}
                      </span>
                      <span className="flex-1">{s.label}</span>
                      {s.hash ? (
                        <a className="num text-[12px]" href={explorer("tx", s.hash)} target="_blank" rel="noreferrer">
                          receipt
                        </a>
                      ) : s.state === "signing" ? (
                        <span className="num text-[12px] text-muted">check your wallet</span>
                      ) : null}
                    </li>
                  ))}
                </ol>
                {budget ? (
                  <div className="mt-8 rounded-lg border border-paid/40 bg-paid-soft/40 p-4">
                    <p className="text-[13px] text-paid">Budget</p>
                    <Pill address={budget} />
                    <pre className="num mt-4 overflow-x-auto rounded-lg bg-ink p-3 text-[12px] leading-5 text-stock">{`const pay = wrapFetch(fetch, {\n  client,\n  purser: "${budget}",\n  account: agentKey,\n});`}</pre>
                    <Link href={`/b/${budget}`} className="mt-4 inline-block text-[15px]">
                      Open its page
                    </Link>
                  </div>
                ) : null}
              </Card>
            ) : null}
          </motion.div>
        </AnimatePresence>
        {error ? <p className="mt-4 text-[14px] text-refused">{error}</p> : null}
      </main>
    </>
  );
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="panel p-6 sm:p-8">
      <h1 className="display text-[30px] leading-tight">{title}</h1>
      {note ? <p className="mt-2 text-[15px] leading-6 text-muted">{note}</p> : null}
      <div className="mt-7">{children}</div>
    </div>
  );
}

function Input(props: { label: string; value: string; onChange: (v: string) => void; suffix?: string; mono?: boolean; placeholder?: string }) {
  return (
    <label className="block">
      <span className="text-[13px] text-muted">{props.label}</span>
      <span className="mt-1.5 flex items-center rounded-xl border border-rule bg-paper focus-within:border-person">
        <input
          value={props.value}
          onChange={(e) => props.onChange(e.target.value.trim())}
          placeholder={props.placeholder}
          inputMode={props.mono ? "text" : "decimal"}
          spellCheck={false}
          className="num min-w-0 flex-1 bg-transparent px-4 py-3 text-[16px] outline-none"
        />
        {props.suffix ? <span className="pr-4 text-[13px] text-muted">{props.suffix}</span> : null}
      </span>
    </label>
  );
}

function Primary({ onClick, children, disabled }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="rounded-full bg-ink px-5 py-3 text-[15px] font-medium text-stock transition-transform hover:-translate-y-px disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Nav({ back, next, ok, nextLabel = "Continue" }: { back: () => void; next: () => void; ok: boolean; nextLabel?: string }) {
  return (
    <div className="mt-8 flex items-center justify-between">
      <button onClick={back} className="text-[15px] text-muted hover:text-ink">
        Back
      </button>
      <Primary onClick={next} disabled={!ok}>
        {nextLabel}
      </Primary>
    </div>
  );
}
