// Reads the payments the README lists straight from Celo: which token moved, from the budget to whom, how much,
// and which Self agent that address belongs to today. Needs no keys.
//   npm run evidence
import { type Address, type Hex, decodeEventLog, parseAbi, parseAbiItem } from "viem";
import { client } from "./env.js";

const REGISTRY: Address = "0xaC3DF9ABf80d0F5c020C06B04Cced27763355944";
const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const registry = parseAbi([
  "function ownerOf(uint256) view returns (address)",
  "function agentIdToAgentKey(uint256) view returns (bytes32)",
  "function getHumanNullifier(uint256) view returns (uint256)",
]);

const payments: { what: string; tx: Hex; agent: bigint }[] = [
  { what: "first payment", tx: "0x4a1c2a675a9d74aa8cead2a9f11dc46a693d4036935bc3eb73c94e9cceedc253", agent: 203n },
  { what: "PrimeSentinel audit", tx: "0xa0b160c398dbef81ddd0b2670ae47e7a71ba0e85eee29065b752bb70e2b5f668", agent: 241n },
  { what: "PrimeSentinel re-audit", tx: "0xd1447c2fcbb871b67b0f203694ddbc9730d659bf420b8181330fa5510e03ba35", agent: 241n },
  { what: "live budget, audit", tx: "0x99909fa18530b36e0f94f7cc6d2e71d6b4169a228bf029d9f7a2c36e2f1eb88c", agent: 241n },
];

for (const p of payments) {
  const receipt = await client.getTransactionReceipt({ hash: p.tx });
  const [owner, key, human] = await Promise.all([
    client.readContract({ address: REGISTRY, abi: registry, functionName: "ownerOf", args: [p.agent] }),
    client.readContract({ address: REGISTRY, abi: registry, functionName: "agentIdToAgentKey", args: [p.agent] }),
    client.readContract({ address: REGISTRY, abi: registry, functionName: "getHumanNullifier", args: [p.agent] }),
  ]);
  for (const log of receipt.logs) {
    let ev;
    try {
      ev = decodeEventLog({ abi: [transfer], data: log.data, topics: log.topics });
    } catch {
      continue;
    }
    const to = ev.args.to.toLowerCase();
    const belongs = to === owner.toLowerCase() ? "owner" : to === `0x${key.slice(26)}` ? "agent key" : null;
    console.log(
      p.what.padEnd(24),
      receipt.status,
      `${Number(ev.args.value) / 1e6} of ${log.address.slice(0, 8)}…`,
      `from ${ev.args.from.slice(0, 8)}… to ${ev.args.to.slice(0, 8)}…`,
      belongs ? `= ${belongs} of Self agent #${p.agent}, person ${human.toString(16).slice(0, 6).toUpperCase()}` : "NOT the agent's address",
    );
  }
}
