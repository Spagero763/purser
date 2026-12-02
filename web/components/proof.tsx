import { BUDGET, FACTORY } from "@/lib/chain";
import { Eyebrow, Heading, Pill } from "./bits";

const suites = [
  {
    name: "On a fork of Celo",
    count: 30,
    body: "Real USDC and USD₮, the real Self registry, real agents: #203 and #189 belong to one person, #150 and #190 to two others, #170 was burned. Pinned to block 83,898,000.",
    cases: [
      "a verified person is paid, in both tokens, through the token's own transfer",
      "no person, a burned agent, or an owner that does not match: refused inside the transfer",
      "two agents of one person share one day; someone else is untouched",
      "the token's permit and cancel cannot be signed against the budget",
      "a relayer cannot redirect, enlarge or replay a payment",
      "windows that cross midnight or run long are refused",
      "a malleable signature and a removed key are refused",
      "a budget opened from the factory is configured in the same call",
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
        <Heading lead="34 tests against live Celo state." rest="Nothing mocked: the tokens and the registry are the ones on mainnet." />

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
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
          {BUDGET ? <Pill address={BUDGET} label="first budget" /> : null}
          <a href="https://github.com/Spagero763/purser" className="ml-auto" target="_blank" rel="noreferrer">
            Source and tests
          </a>
        </div>
      </div>
    </section>
  );
}
