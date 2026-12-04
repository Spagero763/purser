import { type Address, createPublicClient, fallback, http, pad, parseAbi, parseAbiItem } from "viem";
import { celo } from "viem/chains";

export const REGISTRY: Address = "0xaC3DF9ABf80d0F5c020C06B04Cced27763355944";
export const FACTORY = (process.env.NEXT_PUBLIC_FACTORY || "0x58E779587674DCe7724aF85b37eE50a9c88244c8") as Address;
export const BUDGET = (process.env.NEXT_PUBLIC_BUDGET || "0x45c59ac5a310BdfcC42164d2F8245644aFc3B01e") as Address;
// Opened before the provider check; the payments in the proof list came from it.
export const FIRST_BUDGET: Address = "0x6a0A6e618eCF41A323D72a740eB0f19654eCb0Bf";

export const TOKENS = [
  { symbol: "USDC", address: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C" as Address, decimals: 6 },
  { symbol: "USD₮", address: "0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e" as Address, decimals: 6 },
] as const;

export const client = createPublicClient({
  chain: celo,
  transport: fallback([http("https://forno.celo.org"), http("https://rpc.ankr.com/celo"), http("https://1rpc.io/celo")]),
  batch: { multicall: { batchSize: 4_096, wait: 16 } },
});

export const registryAbi = parseAbi([
  "function ownerOf(uint256) view returns (address)",
  "function agentIdToAgentKey(uint256) view returns (bytes32)",
  "function getHumanNullifier(uint256) view returns (uint256)",
  "function isProofFresh(uint256) view returns (bool)",
  "function getAgentId(bytes32) view returns (uint256)",
]);

export const budgetAbi = parseAbi([
  "function owner() view returns (address)",
  "function paused() view returns (bool)",
  "function slotsPerHuman() view returns (uint32)",
  "function maxWindow() view returns (uint32)",
  "function spender(address) view returns (bool)",
  "function serviceSlots(address) view returns (uint32)",
  "function rule(address) view returns (bool allowed, uint128 unit, uint128 ceiling, uint128 feedPerDay)",
  "function humanOf(uint256 agentId, address to) view returns (uint256)",
  "function nextSlot(address token, uint256 nullifier, uint256 day) view returns (uint256)",
  "function nextServiceSlot(address token, address service, uint256 day) view returns (uint256)",
  "function setSpender(address key, bool allowed)",
  "function setRule(address token, bool allowed, uint128 unit, uint128 ceiling, uint128 feedPerDay)",
  "function setService(address service, uint32 slots)",
  "function setLimits(uint32 slotsPerHuman, uint32 maxWindow)",
  "function setPaused(bool paused)",
  "function feed(address token, uint256 amount)",
  "function sweep(address token, address to)",
]);

export const factoryAbi = parseAbi([
  "struct Setup { address token; uint128 unit; uint128 ceiling; uint128 feedPerDay; }",
  "function create(address owner, uint32 slotsPerHuman, uint32 maxWindow, address[] spenders, Setup[] rules, bytes32 salt) returns (address)",
  "event Created(address indexed purser, address indexed owner, bytes32 salt)",
]);

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 value) returns (bool)",
]);

export const transferEvent = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

export type Agent = { id: number; owner: Address; key: Address; nullifier: bigint; fresh: boolean };

// The registry has no way to list an owner's agents, so the site reads every id once and keeps the map.
let people: Promise<Agent[]> | undefined;
export function loadAgents(): Promise<Agent[]> {
  people ??= scan();
  return people;
}

const PAGE = 80;

// A handful of known ids, read in one call, for views that cannot wait for the full scan.
export async function loadSome(ids: number[]): Promise<Agent[]> {
  return (await read(ids.map(BigInt))).agents;
}

function page(start: number) {
  return read(Array.from({ length: PAGE }, (_, i) => BigInt(start + i)));
}

async function read(ids: bigint[]): Promise<{ agents: Agent[]; last: number }> {
  const calls = ids.flatMap((id) =>
    (["ownerOf", "agentIdToAgentKey", "getHumanNullifier", "isProofFresh"] as const).map((functionName) => ({
      address: REGISTRY,
      abi: registryAbi,
      functionName,
      args: [id],
    })),
  );
  const out = await client.multicall({ contracts: calls, allowFailure: true, batchSize: 16_384 });
  const agents: Agent[] = [];
  let last = 0;
  ids.forEach((id, i) => {
    const [owner, key, nullifier, fresh] = out.slice(i * 4, i * 4 + 4);
    if (owner.status !== "success") return;
    last = Number(id);
    agents.push({
      id: Number(id),
      owner: owner.result as Address,
      key: `0x${(key.result as string).slice(26)}` as Address,
      nullifier: nullifier.status === "success" ? (nullifier.result as bigint) : 0n,
      fresh: fresh.status === "success" ? (fresh.result as boolean) : false,
    });
  });
  return { agents, last };
}

// Burned ids leave gaps, so keep reading pages in parallel until one comes back empty.
async function scan(): Promise<Agent[]> {
  const found: Agent[] = [];
  for (let start = 1; start < 8000; start += PAGE * 4) {
    const pages = await Promise.all([0, 1, 2, 3].map((k) => page(start + k * PAGE)));
    pages.forEach((p) => found.push(...p.agents));
    if (pages.some((p) => p.agents.length === 0)) break;
  }
  return found;
}

export type Verdict =
  | { kind: "nobody"; address: Address }
  | { kind: "lapsed"; address: Address; agent: Agent }
  | { kind: "person"; address: Address; agent: Agent; siblings: Agent[]; used?: number; limit?: number }
  | { kind: "service"; address: Address; used: number; limit: number };

export function today(now = Date.now()) {
  return BigInt(Math.floor(now / 1000 / 86400));
}

// Mirrors what the budget checks on chain: a person behind the address, then today's count.
export async function ask(address: Address, budget = BUDGET, token: Address = TOKENS[0].address): Promise<Verdict> {
  const lower = address.toLowerCase();
  const agents = await loadAgents();
  const mine = agents.filter((a) => a.owner.toLowerCase() === lower || a.key.toLowerCase() === lower);
  const live = mine.find((a) => a.nullifier !== 0n && a.fresh);

  if (!live) {
    if (budget) {
      const limit = await client.readContract({ address: budget, abi: budgetAbi, functionName: "serviceSlots", args: [address] });
      if (limit > 0) {
        const used = await client.readContract({
          address: budget,
          abi: budgetAbi,
          functionName: "nextServiceSlot",
          args: [token, address, today()],
        });
        return { kind: "service", address, used: Number(used), limit };
      }
    }
    return mine.length ? { kind: "lapsed", address, agent: mine[0] } : { kind: "nobody", address };
  }

  const siblings = agents.filter((a) => a.nullifier === live.nullifier);
  if (!budget) return { kind: "person", address, agent: live, siblings };

  // The budget has the last word: it also checks who vouched for the person.
  const human = await client.readContract({ address: budget, abi: budgetAbi, functionName: "humanOf", args: [BigInt(live.id), address] });
  if (human === 0n) return { kind: "lapsed", address, agent: live };

  const [used, limit] = await Promise.all([
    client.readContract({ address: budget, abi: budgetAbi, functionName: "nextSlot", args: [token, live.nullifier, today()] }),
    client.readContract({ address: budget, abi: budgetAbi, functionName: "slotsPerHuman" }),
  ]);
  return { kind: "person", address, agent: live, siblings, used: Number(used), limit };
}

export const short = (a: string, n = 4) => `${a.slice(0, 2 + n)}…${a.slice(-n)}`;
export const personTag = (nullifier: bigint) => nullifier.toString(16).slice(0, 6).toUpperCase();
export const explorer = (kind: "address" | "tx", v: string) => `https://celoscan.io/${kind}/${v}`;
export const keyOf = (address: Address) => pad(address);
