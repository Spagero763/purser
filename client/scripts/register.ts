// Mints the agent's ERC-8004 identity on Celo from the agent key, with the attribution tag. Run once.
//   npm run register
import { verifyTx, withAttribution } from "@celo/attribution-tags";
import { type Hex, createWalletClient, decodeEventLog, formatEther, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { celo } from "viem/chains";
import { client, env, need, transport } from "./env.js";

const IDENTITY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432";
const abi = parseAbi([
  "function register(string agentURI) returns (uint256 agentId)",
  "function balanceOf(address owner) view returns (uint256)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
]);

const tag = need("ATTRIBUTION_TAG");
const uri = env.AGENT_URI ?? "https://purser-sigma.vercel.app/.well-known/agent-registration.json";
const account = privateKeyToAccount(need("AGENT_KEY") as Hex);

// The registry stores the URI as given, so a dead link would be a dead identity.
const res = await fetch(uri, { signal: AbortSignal.timeout(10_000) });
if (!res.ok) throw new Error(`registration file unreachable: HTTP ${res.status}`);
const file = (await res.json()) as { name?: string };
console.log("agent   ", account.address);
console.log("file    ", uri, `(${file.name})`);

const held = await client.readContract({ address: IDENTITY, abi, functionName: "balanceOf", args: [account.address] });
if (held > 0n && env.AGAIN !== "1") throw new Error("this key already holds an identity; set AGAIN=1 to mint another");

const gas = await client.getBalance({ address: account.address });
console.log("gas     ", `${formatEther(gas)} CELO`);
if (gas === 0n) throw new Error("the agent key has no CELO for gas");

const wallet = createWalletClient({ account, chain: celo, transport }).extend(withAttribution(tag));
const hash = await wallet.writeContract({ address: IDENTITY, abi, functionName: "register", args: [uri] });
console.log("sent    ", hash);
const receipt = await client.waitForTransactionReceipt({ hash });
if (receipt.status !== "success") throw new Error("registration reverted");

for (const log of receipt.logs) {
  if (log.address.toLowerCase() !== IDENTITY.toLowerCase()) continue;
  try {
    const ev = decodeEventLog({ abi, data: log.data, topics: log.topics });
    if (ev.eventName === "Registered") console.log("agent id", ev.args.agentId, `https://8004scan.io/agents/celo/${ev.args.agentId}`);
  } catch {}
}
const found = await verifyTx({ client, hash });
console.log("tag     ", found?.codes.includes(tag) ? "present" : "MISSING");
console.log(`https://celoscan.io/tx/${hash}`);
