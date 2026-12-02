import type { Address } from "viem";
import { TOKENS } from "./chain";

export type Entry = {
  hash: string;
  time: number;
  kind: "paid" | "fed" | "out";
  counterparty: Address;
  amount: number;
  symbol: string;
};

const known = new Map<string, (typeof TOKENS)[number]>(TOKENS.map((t) => [t.address.toLowerCase(), t]));

// Blockscout's index is far cheaper than walking logs through a public node in 5,000-block pages.
export async function loadLedger(budget: Address, limit = 50): Promise<Entry[]> {
  const res = await fetch(`https://celo.blockscout.com/api/v2/addresses/${budget}/token-transfers?type=ERC-20`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`ledger ${res.status}`);
  const body = (await res.json()) as {
    items: {
      transaction_hash: string;
      timestamp: string;
      from: { hash: string };
      to: { hash: string };
      token: { address_hash?: string; address?: string };
      total: { value: string; decimals: string };
      method?: string | null;
    }[];
  };
  const me = budget.toLowerCase();
  const entries: Entry[] = [];
  for (const it of body.items) {
    const token = known.get((it.token.address_hash ?? it.token.address ?? "").toLowerCase());
    if (!token) continue;
    const out = it.from.hash.toLowerCase() === me;
    entries.push({
      hash: it.transaction_hash,
      time: Date.parse(it.timestamp),
      kind: out ? (it.method === "sweep" ? "out" : "paid") : "fed",
      counterparty: (out ? it.to.hash : it.from.hash) as Address,
      amount: Number(it.total.value) / 10 ** Number(it.total.decimals),
      symbol: token.symbol,
    });
  }
  return entries.slice(0, limit);
}
