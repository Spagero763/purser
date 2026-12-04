import { BUDGET, FACTORY, FIRST_BUDGET, explorer } from "@/lib/chain";
import { Eyebrow, Heading, Pill, Stamp } from "./bits";

const onchain = [
  { when: "2 Dec, 23:40 UTC", what: "Factory deployed, source verified", tx: "0xcaa986dafd3832b653350b0e02a93f32a4218e7f51e7aa63c0ecc567904a1b64" },
  { when: "2 Dec, 23:40 UTC", what: "Budget opened with its key and rules in one call", tx: "0x0ee1c530ee3b4c74cf891a280b009be5d8f97c25d3fdbb58a1bda049a9848832" },
  { when: "2 Dec, 23:40 UTC", what: "Topped up with 1.00 USDC, inside its daily limit", tx: "0x1dc9d1208d2cfb58143fedd0f99abc90467248194c2e9d32e7919165aaa18253" },
  {
    when: "3 Dec, 02:36 UTC",
    what: "Paid 0.01 USDC to the owner of Self agent #203, settled by Celo's x402 facilitator, which paid the gas",
    tx: "0x4a1c2a675a9d74aa8cead2a9f11dc46a693d4036935bc3eb73c94e9cceedc253",
    paid: true,
  },
  { when: "3 Dec, 03:32 UTC", what: "The agent registered its ERC-8004 identity, #10221, from its own key", tx: "0xf090f3d5433d273e282b0861fd2a21928b8ea58de77d9516a47c6b201f88e336" },
  {
    when: "3 Dec, 06:20 UTC",
    what: "Bought a domain audit from PrimeSentinel for 0.01 USDC. The seller checked the agent's person (Self agent #248); the budget checked the seller's (#241)",
    tx: "0xa0b160c398dbef81ddd0b2670ae47e7a71ba0e85eee29065b752bb70e2b5f668",
    paid: true,
  },
  { when: "3 Dec, 06:26 UTC", what: "The audit had found missing security headers on this site. Fixed, then the re-audit passed", tx: "0xd1447c2fcbb871b67b0f203694ddbc9730d659bf420b8181330fa5510e03ba35", paid: true },
  {
    when: "4 Dec, 01:57 UTC",
    what: "A new factory, whose budgets also check that Self's own provider vouched for the person, source verified",
    tx: "0x3256a2b1e9790035b18abc95f9a63001d65b90b33cb0822b98496218989a6fef",
  },
  { when: "4 Dec, 01:57 UTC", what: "The live budget opened from it and topped up with 1.00 USDC", tx: "0x4dfd9e62827ee22150b22f43d05516fd4319e3a41f60635206f11e37a8cd6b32" },
  {
    when: "4 Dec, 02:12 UTC",
    what: "Its first payment: another audit from PrimeSentinel, after the budget confirmed Self's own provider vouched for the seller",
    tx: "0x99909fa18530b36e0f94f7cc6d2e71d6b4169a228bf029d9f7a2c36e2f1eb88c",
    paid: true,
  },
];

const suites = [
  {
    name: "On a fork of Celo",
    count: 38,
    body: "Real USDC and USD₮, the real Self registry, real agents: #203 and #189 belong to one person, #150 and #190 to two others, #170 was burned. Purser's own agent, #248, and the sellers it bought from are read at a later block.",
    cases: [
      "a verified person is paid, in both tokens, through the token's own transfer",
      "no person, a burned agent, or an owner that does not match: refused inside the transfer",
      "two agents of one person share one day; someone else is untouched",
      "the token's permit and cancel cannot be signed against the budget",
      "a relayer cannot redirect, enlarge or replay a payment",
      "windows that cross midnight or run long are refused",
      "a malleable signature and a removed key are refused",
      "a budget opened from the factory is configured in the same call",
      "a seller whose proof expires is refused by name, on a day with unused slots",
      "a person vouched for by any provider but Self's is refused, and every payment stops if Self withdraws its provider",
    ],
  },
  {
    name: "Invariants, under fuzzing",
    count: 4,
    body: "3,600 random calls a run across several days, mixing good and bad payments, rogue keys and top-ups. People reach their cap 8 to 12 times a run.",
    cases: [
      "no person is ever paid past their day, in either token",
      "nothing ever reaches an address with no person behind it",
      "the balance is always exactly what came in minus what was paid",
      "the balance never passes the ceiling",
    ],
  },
];

export function Proof() {
  return (
    <section id="proof" className="border-t border-rule py-28">
      <div className="shell">
        <Eyebrow>Proof</Eyebrow>
        <Heading lead="It has already paid someone." rest="On Celo mainnet, through the x402 path any agent uses." />

        <div className="panel mt-12 overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-rule px-5 py-3">
            <h3 className="text-[15px] font-medium">On Celo mainnet</h3>
            <span className="num text-[12px] text-muted">every line links to its transaction</span>
          </div>
          <ol className="ruled-wide">
            {onchain.map((r, i) => (
              <li key={r.tx} className="grid min-h-[44px] grid-cols-[46px_1fr] items-center border-b border-rule pr-4 last:border-0 sm:border-0 sm:grid-cols-[46px_148px_1fr_auto]">
                <span className="num text-center text-[11px] text-muted">{String(i + 1).padStart(2, "0")}</span>
                <span className="num hidden pl-4 text-[12px] text-muted sm:block">{r.when}</span>
                <a href={explorer("tx", r.tx)} target="_blank" rel="noreferrer" className="py-[11px] pl-4 text-[14px] leading-[22px] text-ink no-underline hover:underline sm:py-0">
                  {r.what}
                </a>
                <span className="hidden pl-4 sm:block">{r.paid ? <Stamp kind="paid" small /> : null}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {suites.map((s) => (
            <div key={s.name} className="panel p-6">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[17px] font-medium">{s.name}</h3>
                <span className="num text-[13px] text-paid">{s.count} passing</span>
              </div>
              <p className="mt-2 text-[14.5px] leading-6 text-muted">{s.body}</p>
              <ul className="mt-5 space-y-2.5">
                {s.cases.map((c) => (
                  <li key={c} className="flex gap-3 text-[14.5px] leading-6">
                    <span className="mt-[9px] h-[7px] w-[7px] shrink-0 rounded-full bg-paid" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 text-[14px]">
          <span className="text-muted">Contracts</span>
          {FACTORY ? <Pill address={FACTORY} label="factory" /> : <span className="num text-[13px] text-muted">factory: deploying</span>}
          {BUDGET ? <Pill address={BUDGET} label="live budget" /> : null}
          <Pill address={FIRST_BUDGET} label="first budget" />
          <a href="https://github.com/Spagero763/purser" className="ml-auto" target="_blank" rel="noreferrer">
            Source and tests
          </a>
        </div>
      </div>
    </section>
  );
}
