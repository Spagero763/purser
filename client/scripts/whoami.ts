// Shows who the keys in .env are on chain: which Self agent signs the agent's requests, whether Self still
// vouches for its person, and whether the budget lists the paying key. Prints addresses, never keys.
//   npm run whoami
import { type Address, type Hex, pad, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { client, env, need } from "./env.js";

const REGISTRY: Address = "0xaC3DF9ABf80d0F5c020C06B04Cced27763355944";
const registry = parseAbi([
  "function getAgentId(bytes32) view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function isVerifiedAgent(bytes32) view returns (bool)",
  "function isProofFresh(uint256) view returns (bool)",
  "function proofExpiresAt(uint256) view returns (uint256)",
  "function getProofProvider(uint256) view returns (address)",
  "function selfProofProvider() view returns (address)",
  "function isApprovedProvider(address) view returns (bool)",
  "function getHumanNullifier(uint256) view returns (uint256)",
  "function getAgentsForNullifier(uint256) view returns (uint256[])",
]);
const budget = parseAbi(["function spender(address) view returns (bool)", "function owner() view returns (address)"]);
const read = <T>(functionName: string, args: unknown[] = [], address: Address = REGISTRY, abi: readonly unknown[] = registry) =>
  client.readContract({ address, abi, functionName, args } as never) as Promise<T>;

const signer = privateKeyToAccount(need("SELF_AGENT_KEY") as Hex).address;
const key = pad(signer);
const id = await read<bigint>("getAgentId", [key]);
console.log("self agent key  ", signer);
if (id === 0n) {
  console.log("self agent      none: this key is not registered with Self Agent ID");
  process.exit(1);
}
const [owner, verified, fresh, expires, provider, selfProvider, nullifier] = await Promise.all([
  read<Address>("ownerOf", [id]),
  read<boolean>("isVerifiedAgent", [key]),
  read<boolean>("isProofFresh", [id]),
  read<bigint>("proofExpiresAt", [id]),
  read<Address>("getProofProvider", [id]),
  read<Address>("selfProofProvider"),
  read<bigint>("getHumanNullifier", [id]),
]);
const approved = await read<boolean>("isApprovedProvider", [provider]);
const siblings = await read<bigint[]>("getAgentsForNullifier", [nullifier]);
console.log("self agent      #" + id, "owned by", owner);
console.log("verified        ", verified, "| proof fresh", fresh, "until", new Date(Number(expires) * 1000).toISOString().slice(0, 10));
console.log("vouched for by  ", provider === selfProvider ? "Self's own provider" : provider, "| approved", approved);
console.log("same person as  ", siblings.map((s) => "#" + s).join(" "));

if (env.AGENT_KEY && env.PURSER) {
  const payer = privateKeyToAccount(env.AGENT_KEY as Hex).address;
  const purser = env.PURSER as Address;
  const [listed, budgetOwner] = await Promise.all([
    read<boolean>("spender", [payer], purser, budget),
    read<Address>("owner", [], purser, budget),
  ]);
  console.log("paying key      ", payer, "| listed on budget", purser, listed, "| budget owner", budgetOwner);
}
