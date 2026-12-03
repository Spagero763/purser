import { readFileSync } from "node:fs";
import { createPublicClient, fallback, http, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { createPayment, settle, verify, type Requirements } from "../src/index.js";

// Reads ../.env without printing it. PURSER and AGENT_KEY are required; X402_API_KEY only for SETTLE=1.
const env: Record<string, string> = { ...process.env } as Record<string, string>;
try {
  for (const line of readFileSync(new URL("../../.env", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && env[m[1]] === undefined) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const purser = env.PURSER as Address;
const key = env.AGENT_KEY as Hex;
if (!purser || !key) throw new Error("set PURSER and AGENT_KEY in ~/purser/.env");

const rpc = (url: string) => http(url, { timeout: 12_000, retryCount: 1 });
const client = createPublicClient({
  chain: celo,
  transport: fallback((env.CELO_RPC ? [env.CELO_RPC] : ["https://forno.celo.org", "https://rpc.ankr.com/celo", "https://1rpc.io/celo"]).map(rpc)),
});
const account = privateKeyToAccount(key);

const tokens = {
  USDC: { asset: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C", name: "USDC", version: "2" },
  USDT: { asset: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e", name: "Tether USD", version: "1" },
} as const;
const token = tokens[(env.TOKEN ?? "USDC") as keyof typeof tokens];
if (!token) throw new Error("TOKEN must be USDC or USDT");

const requirements: Requirements = {
  scheme: "exact",
  network: "eip155:42220",
  amount: env.AMOUNT ?? "10000",
  asset: token.asset as Address,
  payTo: (env.PAY_TO ?? "0x242C4917FdaFB48A845BFD4356D81AE45EE6E77e") as Address,
  maxTimeoutSeconds: 300,
  extra: { name: token.name, version: token.version, selfAgentId: env.PAYEE_AGENT ?? "203" },
};

const payload = await createPayment({ client, purser, account, requirements });
console.log("payer   ", payload.payload.authorization.from);
console.log("payee   ", payload.payload.authorization.to);
console.log("nonce   ", payload.payload.authorization.nonce);
console.log("sig len ", (payload.payload.signature.length - 2) / 2, "bytes");

const checked = await verify(payload);
console.log("verify  ", checked.status, JSON.stringify(checked.body));

if (env.SETTLE === "1") {
  if (!env.X402_API_KEY) throw new Error("SETTLE=1 needs X402_API_KEY");
  const done = await settle(payload, env.X402_API_KEY);
  console.log("settle  ", done.status, JSON.stringify(done.body));
}
