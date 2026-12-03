import Link from "next/link";
import { BUDGET } from "@/lib/chain";
import { Ask } from "./ask";
import { Screen } from "./screen";

export function Hero() {
  return (
    <section className="shell grid items-start gap-12 pb-24 pt-14 lg:grid-cols-[1fr_1.05fr] lg:pt-20">
      <div>
        <p className="eyebrow mb-6">An on-chain budget for AI agents, on Celo</p>
        <h1 className="display text-[44px] leading-[1.02] sm:text-[64px]">
          Your agent will pay whoever asks.
          <span className="text-muted"> Purser makes it pay people, and only so much each.</span>
        </h1>
        <p className="mt-7 max-w-[54ch] text-[17px] leading-7 text-ink/85">
          On 18 March 2025 two replies were slipped into aixbt&apos;s queue and the agent sent{" "}
          <a
            href="https://basescan.org/tx/0xddf07a87ec863b45fc91ea519acc7b6c318a6fdd49968d9a17aba8a0e135ee2a"
            target="_blank"
            rel="noreferrer"
          >
            55.5 ETH
          </a>
          , about $100,000, to one brand-new address. Nothing in the payment asked who was on the other end.
        </p>
        <p className="mt-4 max-w-[54ch] text-[17px] leading-7 text-ink/85">
          A Purser budget is the payer of every payment your agent makes. Before a cent moves, the token itself asks it two
          things: is a verified person behind this address, and how much has that person had today.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            href="/new"
            className="rounded-full bg-ink px-5 py-3 text-[15px] font-medium text-stock no-underline transition-transform hover:-translate-y-px"
          >
            Open a budget
          </Link>
          <a href="#how" className="rounded-full px-4 py-3 text-[15px] text-muted no-underline hover:text-ink">
            How it works
          </a>
        </div>
        <div className="mt-10 max-w-[520px]">
          <p className="mb-2 text-[13px] text-muted">Ask the budget about any address, live:</p>
          <Ask budget={BUDGET} />
        </div>
      </div>
      <Screen />
    </section>
  );
}
