import { type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { createPayment, settle, verify, type Requirements } from "../src/index.js";
import { client, env, tokens } from "./env.js";

const purser = env.PURSER as Address;
const key = env.AGENT_KEY as Hex;
if (!purser || !key) throw new Error("set PURSER and AGENT_KEY in ~/purser/.env");

const account = privateKeyToAccount(key);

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
