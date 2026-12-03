import { toDataSuffix } from "@celo/attribution-tags";
import {
  type Address,
  type Hex,
  type LocalAccount,
  type PublicClient,
  type WalletClient,
  concat,
  encodeAbiParameters,
  encodeFunctionData,
  pad,
} from "viem";

export const REGISTRY: Address = "0xaC3DF9ABf80d0F5c020C06B04Cced27763355944";
export const NETWORK = "eip155:42220";

export const purserAbi = [
  {
    type: "function",
    name: "quote",
    stateMutability: "view",
    inputs: [{ name: "p", type: "tuple", components: paymentComponents() }],
    outputs: [
      { name: "nonce", type: "bytes32" },
      { name: "digest", type: "bytes32" },
    ],
  },
  {
    type: "function",
    name: "humanOf",
    stateMutability: "view",
    inputs: [
      { name: "agentId", type: "uint256" },
      { name: "to", type: "address" },
    ],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "nextSlot",
    stateMutability: "view",
    inputs: [
      { name: "token", type: "address" },
      { name: "nullifier", type: "uint256" },
      { name: "day", type: "uint256" },
    ],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "nextServiceSlot",
    stateMutability: "view",
    inputs: [
      { name: "token", type: "address" },
      { name: "service", type: "address" },
      { name: "day", type: "uint256" },
    ],
    outputs: [{ type: "uint256" }],
  },
  { type: "function", name: "slotsPerHuman", stateMutability: "view", inputs: [], outputs: [{ type: "uint32" }] },
  { type: "function", name: "maxWindow", stateMutability: "view", inputs: [], outputs: [{ type: "uint32" }] },
  { type: "function", name: "paused", stateMutability: "view", inputs: [], outputs: [{ type: "bool" }] },
  {
    type: "function",
    name: "serviceSlots",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "uint32" }],
  },
  {
    type: "function",
    name: "spender",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [{ type: "bool" }],
  },
  {
    type: "function",
    name: "rule",
    stateMutability: "view",
    inputs: [{ type: "address" }],
    outputs: [
      { name: "allowed", type: "bool" },
      { name: "unit", type: "uint128" },
      { name: "ceiling", type: "uint128" },
      { name: "feedPerDay", type: "uint128" },
    ],
  },
] as const;

const registryAbi = [
  {
    type: "function",
    name: "getAgentId",
    stateMutability: "view",
    inputs: [{ name: "agentKey", type: "bytes32" }],
    outputs: [{ type: "uint256" }],
  },
] as const;

function paymentComponents() {
  return [
    { name: "token", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "agentId", type: "uint256" },
    { name: "slot", type: "uint256" },
  ] as const;
}

export type Requirements = {
  scheme: "exact";
  network: string;
  amount: string;
  asset: Address;
  payTo: Address;
  maxTimeoutSeconds: number;
  extra?: { name?: string; version?: string; selfAgentId?: string | number; [k: string]: unknown };
};

export type PaymentPayload = {
  x402Version: 2;
  accepted: Requirements;
  payload: {
    signature: Hex;
    authorization: { from: Address; to: Address; value: string; validAfter: string; validBefore: string; nonce: Hex };
  };
};

export type Payment = {
  token: Address;
  to: Address;
  value: bigint;
  validAfter: bigint;
  validBefore: bigint;
  agentId: bigint;
  slot: bigint;
};

export class PurserRefusal extends Error {
  constructor(
    readonly reason: "paused" | "token" | "unit" | "payee" | "cap" | "spender",
    message: string,
  ) {
    super(message);
    this.name = "PurserRefusal";
  }
}

type Route = { kind: "human"; agentId: bigint; nullifier: bigint } | { kind: "service" };

// A seller can name its Self agent in the 402 under extra.selfAgentId. Without it, payTo is tried as an
// agent key, then as a service the budget's owner listed.
export async function resolvePayee(
  client: PublicClient,
  purser: Address,
  payTo: Address,
  hint?: string | number,
): Promise<Route> {
  const candidates: bigint[] = [];
  if (hint !== undefined && hint !== "") candidates.push(BigInt(hint));
  const byKey = await client
    .readContract({ address: REGISTRY, abi: registryAbi, functionName: "getAgentId", args: [pad(payTo)] })
    .catch(() => 0n);
  if (byKey !== 0n) candidates.push(byKey);

  const tryAll = async (ids: bigint[]): Promise<Route | undefined> => {
    for (const agentId of ids) {
      const nullifier = await client.readContract({
        address: purser,
        abi: purserAbi,
        functionName: "humanOf",
        args: [agentId, payTo],
      });
      if (nullifier !== 0n) return { kind: "human", agentId, nullifier };
    }
  };
  const found = (await tryAll(candidates)) ?? (await tryAll(await agentsOwnedBy(payTo).catch(() => [])));
  if (found) return found;

  const slots = await client.readContract({ address: purser, abi: purserAbi, functionName: "serviceSlots", args: [payTo] });
  if (slots > 0) return { kind: "service" };
  throw new PurserRefusal("payee", `${payTo} has no verified human behind it and is not a listed service`);
}

// The registry cannot list an owner's agents, and many sellers are paid at the owner's address. Self agents
// cannot be transferred, so their mint logs name the owner. This is only a hint: the budget re-checks
// ownership and proof freshness on chain before it pays.
export async function agentsOwnedBy(owner: Address, explorer = "https://celo.blockscout.com/api"): Promise<bigint[]> {
  const topic = `0x${owner.slice(2).toLowerCase().padStart(64, "0")}`;
  const url =
    `${explorer}?module=logs&action=getLogs&address=${REGISTRY}&fromBlock=0&toBlock=latest` +
    `&topic0=0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef&topic2=${topic}&topic0_2_opr=and`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  const body = (await res.json()) as { result?: { topics: Hex[] }[] };
  return (Array.isArray(body.result) ? body.result : []).map((l) => BigInt(l.topics[3]));
}

export async function createPayment(opts: {
  client: PublicClient;
  purser: Address;
  account: LocalAccount;
  requirements: Requirements;
  now?: number;
}): Promise<PaymentPayload> {
  const { client, purser, account, requirements: req } = opts;
  const token = req.asset;
  const value = BigInt(req.amount);
  const now = BigInt(opts.now ?? Math.floor(Date.now() / 1000));

  const [paused, rule, maxWindow, slotsPerHuman, isSpender] = await Promise.all([
    client.readContract({ address: purser, abi: purserAbi, functionName: "paused" }),
    client.readContract({ address: purser, abi: purserAbi, functionName: "rule", args: [token] }),
    client.readContract({ address: purser, abi: purserAbi, functionName: "maxWindow" }),
    client.readContract({ address: purser, abi: purserAbi, functionName: "slotsPerHuman" }),
    client.readContract({ address: purser, abi: purserAbi, functionName: "spender", args: [account.address] }),
  ]);
  if (paused) throw new PurserRefusal("paused", "budget is paused");
  if (!isSpender) throw new PurserRefusal("spender", `${account.address} is not a spender on this budget`);
  const [allowed, unit] = rule;
  if (!allowed) throw new PurserRefusal("token", `${token} is not allowed on this budget`);
  if (value === 0n || value > unit) throw new PurserRefusal("unit", `${value} is over the per-payment limit of ${unit}`);

  const route = await resolvePayee(client, purser, req.payTo, req.extra?.selfAgentId);

  const validAfter = now - 5n;
  const day = validAfter / 86400n;
  const span = BigInt(Math.min(req.maxTimeoutSeconds || 60, maxWindow));
  const dayEnd = (day + 1n) * 86400n;
  const validBefore = validAfter + span > dayEnd ? dayEnd : validAfter + span;

  let slot: bigint;
  let limit: bigint;
  if (route.kind === "human") {
    slot = await client.readContract({
      address: purser,
      abi: purserAbi,
      functionName: "nextSlot",
      args: [token, route.nullifier, day],
    });
    limit = BigInt(slotsPerHuman);
  } else {
    slot = await client.readContract({
      address: purser,
      abi: purserAbi,
      functionName: "nextServiceSlot",
      args: [token, req.payTo, day],
    });
    limit = BigInt(await client.readContract({ address: purser, abi: purserAbi, functionName: "serviceSlots", args: [req.payTo] }));
  }
  if (slot >= limit) throw new PurserRefusal("cap", `${req.payTo} has had every payment allowed today`);

  const payment: Payment = {
    token,
    to: req.payTo,
    value,
    validAfter,
    validBefore,
    agentId: route.kind === "human" ? route.agentId : 0n,
    slot,
  };
  const [nonce, digest] = await client.readContract({ address: purser, abi: purserAbi, functionName: "quote", args: [payment] });
  if (BigInt(nonce) === 0n) throw new PurserRefusal("payee", "budget refused to quote this payment");

  const signature = await account.sign!({ hash: digest });
  const blob = encodeAbiParameters(
    [{ type: "tuple", components: paymentComponents() }, { type: "bytes" }],
    [payment, signature],
  );

  return {
    x402Version: 2,
    accepted: req,
    payload: {
      signature: blob,
      authorization: {
        from: purser,
        to: req.payTo,
        value: value.toString(),
        validAfter: validAfter.toString(),
        validBefore: validBefore.toString(),
        nonce,
      },
    },
  };
}

const balanceAbi = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
] as const;

const tokenAbi = [
  {
    type: "function",
    name: "transferWithAuthorization",
    stateMutability: "nonpayable",
    inputs: [
      { name: "from", type: "address" },
      { name: "to", type: "address" },
      { name: "value", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "nonce", type: "bytes32" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
] as const;

// Pays a person straight from the budget, with the agent's own key sending the transfer: the agent pays
// the gas, and the owner's attribution tag rides at the end of the calldata where tag readers look.
// The budget answers exactly as it does for an x402 payment; only the sender changes.
export async function payDirect(opts: {
  client: PublicClient;
  wallet: WalletClient;
  account: LocalAccount;
  purser: Address;
  token: Address;
  to: Address;
  amount: bigint;
  agentId?: bigint | number;
  tag?: string;
}): Promise<Hex> {
  const { client, wallet, account, purser, token, to, amount, tag } = opts;
  const payload = await createPayment({
    client,
    purser,
    account,
    requirements: {
      scheme: "exact",
      network: NETWORK,
      amount: amount.toString(),
      asset: token,
      payTo: to,
      maxTimeoutSeconds: 300,
      extra: opts.agentId === undefined ? undefined : { selfAgentId: opts.agentId.toString() },
    },
  });
  const a = payload.payload.authorization;
  const call = encodeFunctionData({
    abi: tokenAbi,
    functionName: "transferWithAuthorization",
    args: [a.from, a.to, BigInt(a.value), BigInt(a.validAfter), BigInt(a.validBefore), a.nonce, payload.payload.signature],
  });
  return wallet.sendTransaction({
    account,
    chain: wallet.chain,
    to: token,
    data: tag ? concat([call, toDataSuffix(tag) as Hex]) : call,
  });
}

const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64");
const decode = <T>(v: string) => JSON.parse(Buffer.from(v, "base64").toString("utf8")) as T;

// Wraps fetch so a 402 from an x402 seller is paid from the budget, never from the agent's own key.
// The first offer in a token the budget allows is taken. `agentId` names the agent's ERC-8004
// identity on the paid request, for sellers that write reputation for the agents that pay them.
export function wrapFetch(
  fetchImpl: typeof fetch,
  opts: { client: PublicClient; purser: Address; account: LocalAccount; assets?: Address[]; agentId?: bigint | number },
): typeof fetch {
  return async (input, init) => {
    const first = await fetchImpl(input, init);
    if (first.status !== 402) return first;

    const header = first.headers.get("payment-required");
    const offer = header
      ? decode<{ accepts: Requirements[] }>(header)
      : ((await first.clone().json()) as { accepts: Requirements[] });
    const wanted = (opts.assets ?? []).map((a) => a.toLowerCase());
    let req: Requirements | undefined;
    for (const r of offer.accepts ?? []) {
      if (r.scheme !== "exact" || r.network !== NETWORK) continue;
      if (wanted.length && !wanted.includes(r.asset.toLowerCase())) continue;
      const [[allowed], held] = await Promise.all([
        opts.client.readContract({ address: opts.purser, abi: purserAbi, functionName: "rule", args: [r.asset] }),
        opts.client.readContract({ address: r.asset, abi: balanceAbi, functionName: "balanceOf", args: [opts.purser] }),
      ]);
      if (allowed && held >= BigInt(r.amount)) {
        req = r;
        break;
      }
    }
    if (!req) return first;

    const payload = await createPayment({ ...opts, requirements: req });
    const headers = new Headers(init?.headers);
    headers.set("payment-signature", encode(payload));
    if (opts.agentId !== undefined) headers.set("x-8004-agent-id", opts.agentId.toString());
    return fetchImpl(input, { ...init, headers });
  };
}

// Adapts a Self Agent ID client (`new SelfAgent({ privateKey })` from @selfxyz/agent-sdk) into a fetch
// that signs every request, for sellers that only serve agents with a verified person behind them.
// Pass the result to wrapFetch: the seller checks the buyer's person, the budget checks the seller's.
export function selfSigned(agent: { fetch(url: string, init?: RequestInit): Promise<Response> }): typeof fetch {
  return ((input: string | URL | Request, init?: RequestInit) =>
    agent.fetch(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, init)) as typeof fetch;
}

export async function verify(payload: PaymentPayload, facilitator = "https://api.x402.celo.org") {
  return post(`${facilitator}/verify`, payload);
}

export async function settle(payload: PaymentPayload, apiKey: string, facilitator = "https://api.x402.celo.org") {
  return post(`${facilitator}/settle`, payload, { "x-api-key": apiKey });
}

async function post(url: string, payload: PaymentPayload, extra: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...extra },
    body: JSON.stringify({ x402Version: 2, paymentPayload: payload, paymentRequirements: payload.accepted }),
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}
