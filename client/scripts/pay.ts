// Pays a verified person from the budget, sent by the agent's own key with the attribution tag.
//   PAY_TO=0x… PAYEE_AGENT=150 AMOUNT=0.01 npm run pay
import { verifyTx } from "@celo/attribution-tags";
import { type Address, type Hex, createWalletClient, formatEther, parseUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { PurserRefusal, payDirect } from "../src/index.js";
import { client, env, need, tokens, transport } from "./env.js";

const tag = need("ATTRIBUTION_TAG");
if (!/^[a-z0-9_]{1,32}$/.test(tag)) throw new Error("ATTRIBUTION_TAG is not a valid code");
const token = tokens[(env.TOKEN ?? "USDC") as keyof typeof tokens];
if (!token) throw new Error("TOKEN must be USDC or USDT");

const account = privateKeyToAccount(need("AGENT_KEY") as Hex);
const purser = need("PURSER") as Address;
const to = need("PAY_TO") as Address;
const amount = parseUnits(env.AMOUNT ?? "0.01", 6);

const gas = await client.getBalance({ address: account.address });
console.log("agent   ", account.address, `${formatEther(gas)} CELO`);
if (gas === 0n) throw new Error("the agent key has no CELO for gas");

const wallet = createWalletClient({ account, chain: celo, transport });
try {
  const hash = await payDirect({
    client,
    wallet,
    account,
    purser,
    token: token.asset,
    to,
    amount,
    agentId: env.PAYEE_AGENT ? BigInt(env.PAYEE_AGENT) : undefined,
    tag,
  });
  console.log("sent    ", hash);
  const receipt = await client.waitForTransactionReceipt({ hash });
  console.log("status  ", receipt.status, "block", receipt.blockNumber, "gas", receipt.gasUsed);
  const found = await verifyTx({ client, hash });
  console.log("tag     ", found?.codes.includes(tag) ? "present" : "MISSING");
  console.log(`https://celoscan.io/tx/${hash}`);
} catch (e) {
  if (e instanceof PurserRefusal) {
    console.log("refused ", e.reason, e.message);
    process.exit(1);
  }
  throw e;
}
