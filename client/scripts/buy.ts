// Buys one x402 request from the budget. Signs it with the agent's Self Agent ID when SELF_AGENT_KEY is set.
//   URL=https://… [METHOD=POST BODY='{…}'] npm run buy
import { SelfAgent } from "@selfxyz/agent-sdk";
import { type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { NETWORK, PurserRefusal, type Requirements, purserAbi, resolvePayee, selfSigned, wrapFetch } from "../src/index.js";
import { client, env, need } from "./env.js";

const url = need("URL");
const method = (env.METHOD ?? "GET").toUpperCase();
const body = env.BODY || undefined;
const account = privateKeyToAccount(need("AGENT_KEY") as Hex);
const purser = need("PURSER") as Address;

const base = env.SELF_AGENT_KEY ? selfSigned(new SelfAgent({ privateKey: env.SELF_AGENT_KEY, network: "mainnet" })) : fetch;
const pay = wrapFetch(base, { client, purser, account, agentId: env.ERC8004_ID ? BigInt(env.ERC8004_ID) : undefined });

// QUOTE=1 stops at the 402: it prints each Celo offer and whether the budget would pay it. Nothing is signed for payment.
if (env.QUOTE === "1") {
  const res = await base(url, { method, body, headers: body ? { "content-type": "application/json" } : undefined });
  console.log("status  ", res.status);
  if (res.status !== 402) {
    console.log((await res.text()).slice(0, 600));
    process.exit(0);
  }
  const header = res.headers.get("payment-required");
  const offer = header ? JSON.parse(Buffer.from(header, "base64").toString("utf8")) : await res.json();
  for (const r of (offer.accepts ?? []) as Requirements[]) {
    if (r.network !== NETWORK) continue;
    const [allowed, unit] = await client.readContract({ address: purser, abi: purserAbi, functionName: "rule", args: [r.asset] });
    let verdict: string;
    try {
      const route = await resolvePayee(client, purser, r.payTo, r.extra?.selfAgentId);
      verdict = route.kind === "human" ? `pays a verified person (Self agent #${route.agentId})` : "pays a listed service";
    } catch (e) {
      verdict = e instanceof PurserRefusal ? `refused: ${e.message}` : String(e);
    }
    const amount = BigInt(r.amount);
    const fits = !allowed ? "token not allowed" : amount > unit ? `over the ${unit} limit a payment` : "within the limit";
    console.log(`offer    ${r.amount} of ${r.asset.slice(0, 10)}… to ${r.payTo}: ${fits}; ${verdict}`);
  }
  process.exit(0);
}

try {
  const res = await pay(url, { method, body, headers: body ? { "content-type": "application/json" } : undefined });
  console.log("status  ", res.status);
  const receipt = res.headers.get("payment-response");
  if (receipt) {
    const r = JSON.parse(Buffer.from(receipt, "base64").toString("utf8"));
    console.log("paid    ", r.transaction ? `https://celoscan.io/tx/${r.transaction}` : JSON.stringify(r));
  }
  const text = await res.text();
  console.log(text.length > 1500 ? `${text.slice(0, 1500)}…` : text);
} catch (e) {
  if (e instanceof PurserRefusal) {
    console.log("refused ", e.reason, e.message);
    process.exit(1);
  }
  throw e;
}
