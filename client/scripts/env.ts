import { readFileSync } from "node:fs";
import { createPublicClient, fallback, http } from "viem";
import { celo } from "viem/chains";

// Reads ~/purser/.env (or PURSER_ENV) without printing it. Values already in the environment win.
export const env: Record<string, string> = { ...process.env } as Record<string, string>;
try {
  for (const line of readFileSync(env.PURSER_ENV ?? new URL("../../.env", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && env[m[1]] === undefined) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const urls = env.CELO_RPC ? [env.CELO_RPC] : ["https://forno.celo.org", "https://rpc.ankr.com/celo", "https://1rpc.io/celo"];
export const transport = fallback(urls.map((u) => http(u, { timeout: 12_000, retryCount: 1 })));
export const client = createPublicClient({ chain: celo, transport });

export const tokens = {
  USDC: { asset: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C", name: "USDC", version: "2" },
  USDT: { asset: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e", name: "Tether USD", version: "1" },
} as const;

export function need(name: string): string {
  const v = env[name];
  if (!v) throw new Error(`set ${name} in ~/purser/.env`);
  return v;
}
