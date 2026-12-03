"use client";

import { notFound, useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { type Address, type WalletClient, formatUnits, isAddress, parseUnits } from "viem";
import { Ask } from "@/components/ask";
import { Pill } from "@/components/bits";
import { Header } from "@/components/header";
import { BudgetView } from "@/components/ledger";
import { TOKENS, budgetAbi, client, erc20Abi, explorer } from "@/lib/chain";
import { connect, plain } from "@/lib/wallet";

export default function BudgetPage() {
  const { address } = useParams<{ address: string }>();
  if (!isAddress(address)) notFound();
  const budget = address as Address;

  const [owner, setOwner] = useState<Address>();
  const [me, setMe] = useState<Address>();
  const [wallet, setWallet] = useState<WalletClient>();
  const [exists, setExists] = useState<boolean | null>(null);
  const [terms, setTerms] = useState<{ unit: string; perPerson: number; paused: boolean }>();

  useEffect(() => {
    Promise.all([
      client.readContract({ address: budget, abi: budgetAbi, functionName: "owner" }),
      client.readContract({ address: budget, abi: budgetAbi, functionName: "slotsPerHuman" }),
      client.readContract({ address: budget, abi: budgetAbi, functionName: "paused" }),
      client.readContract({ address: budget, abi: budgetAbi, functionName: "rule", args: [TOKENS[0].address] }),
    ])
      .then(([o, perPerson, paused, rule]) => {
        setOwner(o);
        setTerms({ unit: formatUnits(rule[1], 6), perPerson, paused });
        setExists(true);
      })
      .catch(() => setExists(false));
  }, [budget]);

  async function signIn() {
    const c = await connect();
    setWallet(c.wallet);
    setMe(c.account);
  }

  const isOwner = me && owner && me.toLowerCase() === owner.toLowerCase();

  return (
    <>
      <Header />
      <main className="shell pb-28 pt-12">
        <p className="eyebrow mb-4">A Purser budget on Celo</p>
        <h1 className="display max-w-[30ch] text-[36px] leading-[1.08] sm:text-[48px]">
          {!terms ? (
            <span className="text-muted">Reading the budget</span>
          ) : terms.paused ? (
            <>
              Paused.<span className="text-muted"> It pays nobody until its owner resumes it.</span>
            </>
          ) : (
            <>
              Pays verified people only.
              <span className="text-muted">
                {" "}
                Up to {terms.unit} USDC a payment, {words(terms.perPerson)} {terms.perPerson === 1 ? "payment" : "payments"} a person a day.
              </span>
            </>
          )}
        </h1>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-[14px] text-muted">
          <span className="flex items-center gap-2">
            budget <Pill address={budget} />
          </span>
          {owner ? (
            <span className="flex items-center gap-2">
              owner <Pill address={owner} />
            </span>
          ) : null}
        </div>

        {exists === false ? (
          <p className="panel mt-10 p-6 text-[15px]">This address is not a Purser budget on Celo.</p>
        ) : (
          <>
            <div className="mt-10 max-w-[560px]">
              <p className="mb-2 text-[13px] text-muted">Would this budget pay an address right now?</p>
              <Ask budget={budget} />
            </div>
            <BudgetView budget={budget} />
            <div className="mt-10">
              {isOwner && wallet && me ? (
                <Controls budget={budget} wallet={wallet} me={me} />
              ) : (
                <button onClick={() => signIn().catch(() => {})} className="text-[15px] text-muted underline hover:text-ink">
                  {me ? "This wallet does not own the budget" : "Owner? Connect to change the rules"}
                </button>
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}

function Controls({ budget, wallet, me }: { budget: Address; wallet: WalletClient; me: Address }) {
  const [key, setKey] = useState("");
  const [service, setService] = useState("");
  const [serviceSlots, setServiceSlots] = useState("5");
  const [amount, setAmount] = useState("0.50");
  const [note, setNote] = useState<{ ok: boolean; text: string; hash?: string } | null>(null);
  const usdc = TOKENS[0];

  async function send(label: string, run: () => Promise<`0x${string}`>) {
    setNote({ ok: true, text: `${label}: check your wallet` });
    try {
      const hash = await run();
      await client.waitForTransactionReceipt({ hash });
      setNote({ ok: true, text: `${label}: done`, hash });
    } catch (e) {
      setNote({ ok: false, text: plain(e) });
    }
  }

  const call = (functionName: string, args: readonly unknown[]) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    wallet.writeContract({ account: me, chain: wallet.chain, address: budget, abi: budgetAbi, functionName, args } as any);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Box title="Agent keys" note="Keys that may sign payments. Removing one stops it at once.">
        <Row value={key} onChange={setKey} placeholder="0x…" />
        <div className="mt-3 flex gap-2">
          <Btn disabled={!isAddress(key)} onClick={() => send("Key added", () => call("setSpender", [key, true]))}>
            Add
          </Btn>
          <Btn disabled={!isAddress(key)} onClick={() => send("Key removed", () => call("setSpender", [key, false]))}>
            Remove
          </Btn>
        </div>
      </Box>
      <Box title="Named services" note="Sellers paid without a person behind them, each with its own count a day. Zero removes one.">
        <Row value={service} onChange={setService} placeholder="0x…" />
        <div className="mt-3 flex gap-2">
          <Row value={serviceSlots} onChange={setServiceSlots} small />
          <Btn
            disabled={!isAddress(service)}
            onClick={() => send("Service set", () => call("setService", [service, Number(serviceSlots)]))}
          >
            Set
          </Btn>
        </div>
      </Box>
      <Box title="Top up" note="Two signatures: allow, then take. Limited by the daily amount and the ceiling.">
        <Row value={amount} onChange={setAmount} suffix="USDC" />
        <div className="mt-3">
          <Btn
            onClick={() =>
              send("Topped up", async () => {
                const wei = parseUnits(amount, usdc.decimals);
                const allowance = await client.readContract({ address: usdc.address, abi: erc20Abi, functionName: "allowance", args: [me, budget] });
                if (allowance < wei) {
                  const h = await wallet.writeContract({
                    account: me,
                    chain: wallet.chain,
                    address: usdc.address,
                    abi: erc20Abi,
                    functionName: "approve",
                    args: [budget, wei],
                  });
                  await client.waitForTransactionReceipt({ hash: h });
                }
                return call("feed", [usdc.address, wei]);
              })
            }
          >
            Top up
          </Btn>
        </div>
      </Box>
      <Box title="Stop" note="Pause refuses every payment until you resume. Withdraw sends everything back to you.">
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => send("Paused", () => call("setPaused", [true]))}>Pause</Btn>
          <Btn onClick={() => send("Resumed", () => call("setPaused", [false]))}>Resume</Btn>
          {TOKENS.map((t) => (
            <Btn key={t.symbol} onClick={() => send(`${t.symbol} withdrawn`, () => call("sweep", [t.address, me]))}>
              Withdraw {t.symbol}
            </Btn>
          ))}
        </div>
      </Box>
      {note ? (
        <p className={`text-[14px] ${note.ok ? "text-ink" : "text-refused"}`}>
          {note.text}{" "}
          {note.hash ? (
            <a href={explorer("tx", note.hash)} target="_blank" rel="noreferrer" className="num text-[12px]">
              receipt
            </a>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

function Box({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <div className="panel p-6">
      <h2 className="text-[16px] font-medium">{title}</h2>
      <p className="mt-1 text-[14px] leading-6 text-muted">{note}</p>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function Row(p: { value: string; onChange: (v: string) => void; placeholder?: string; suffix?: string; small?: boolean }) {
  return (
    <span className={`flex items-center rounded-xl border border-rule bg-paper ${p.small ? "w-20" : ""}`}>
      <input
        value={p.value}
        onChange={(e) => p.onChange(e.target.value.trim())}
        placeholder={p.placeholder}
        spellCheck={false}
        className="num min-w-0 flex-1 bg-transparent px-3.5 py-2.5 text-[14px] outline-none"
      />
      {p.suffix ? <span className="pr-3.5 text-[13px] text-muted">{p.suffix}</span> : null}
    </span>
  );
}

function Btn({ onClick, children, disabled }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="rounded-full border border-ink px-4 py-2 text-[14px] transition-colors hover:bg-ink hover:text-stock disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function words(n: number) {
  return ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? String(n);
}
