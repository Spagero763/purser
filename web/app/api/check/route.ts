import { HEADERS, SelfAgentVerifier } from "@selfxyz/agent-sdk";
import { type Address, isAddress } from "viem";
import { BUDGET, ask, personTag } from "@/lib/chain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Answers "would this budget pay that address today?", and only for agents verified with Self: the rule
// the budget applies to whoever it pays, applied here to whoever asks. Several agents of one person are
// fine, so the per-human limit is off; each agent gets a few answers a minute.
const verifier = SelfAgentVerifier.create()
  .network("mainnet")
  .requireSelfProvider(true)
  .sybilLimit(0)
  .rateLimit({ perMinute: 20 })
  .build();

export async function GET(req: Request) {
  const h = req.headers;
  const signature = h.get(HEADERS.SIGNATURE);
  const timestamp = h.get(HEADERS.TIMESTAMP);
  if (!signature || !timestamp) {
    return Response.json({ error: "Sign the request as an agent verified with Self Agent ID" }, { status: 401 });
  }

  let who;
  try {
    who = await verifier.verify({
      signature,
      timestamp,
      method: req.method,
      url: req.url,
      keytype: h.get(HEADERS.KEYTYPE) ?? undefined,
      agentKey: h.get(HEADERS.KEY) ?? undefined,
    });
  } catch {
    return Response.json({ error: "Could not read the Self registry, try again" }, { status: 503 });
  }
  if (!who.valid) {
    const status = who.retryAfterMs ? 429 : 401;
    return Response.json({ error: who.error, retryAfterMs: who.retryAfterMs }, { status });
  }

  const params = new URL(req.url).searchParams;
  const address = params.get("address") ?? "";
  const budget = params.get("budget") || BUDGET;
  if (!isAddress(address) || !isAddress(budget)) {
    return Response.json({ error: "address and budget must be addresses" }, { status: 400 });
  }

  const v = await ask(address as Address, budget as Address);
  const answer =
    v.kind === "person"
      ? {
          verdict: v.used !== undefined && v.limit !== undefined && v.used >= v.limit ? "spent for today" : "pays",
          selfAgent: v.agent.id,
          person: personTag(v.agent.nullifier),
          agentsOfThisPerson: v.siblings.map((a) => a.id),
          paidToday: v.used,
          limit: v.limit,
        }
      : v.kind === "service"
        ? { verdict: v.used >= v.limit ? "spent for today" : "pays", service: true, paidToday: v.used, limit: v.limit }
        : v.kind === "lapsed"
          ? { verdict: "refuses", reason: "the Self proof behind this address no longer counts", selfAgent: v.agent.id }
          : { verdict: "refuses", reason: "no person verified with Self stands behind this address" };

  return Response.json({ budget, address, ...answer, askedBy: { selfAgent: Number(who.agentId), agent: who.agentAddress } });
}
