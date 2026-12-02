import Link from "next/link";
import { Mark } from "./header";
import { Eyebrow, Heading } from "./bits";

const code = `import { wrapFetch } from "purser";

const pay = wrapFetch(fetch, {
  client,                 // a viem public client on Celo
  purser: "0x…",          // your budget
  account: agentKey,      // the key your agent signs with
});

const res = await pay("https://seller.example/api/answer");`;

export function Developers() {
  return (
    <section id="developers" className="border-t border-rule py-28">
      <div className="shell grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <Eyebrow>For developers</Eyebrow>
          <Heading lead="One wrapper around fetch." rest="Your x402 calls stay the same." />
          <p className="mt-6 max-w-[48ch] text-[16px] leading-7 text-ink/80">
            When a seller answers 402, the wrapper finds the person behind the seller, picks the next free slot for today,
            asks the budget for the exact transfer, signs it with your agent&apos;s key and pays. If the budget would say no, it
            says why before anything is signed.
          </p>
          <p className="mt-4 max-w-[48ch] text-[15px] leading-7 text-muted">
            Sellers can name their Self agent in the 402 with <span className="num text-ink">extra.selfAgentId</span>. Without it,
            the wrapper tries the pay-to address as an agent key, then as a service the owner listed.
          </p>
        </div>
        <pre className="num overflow-x-auto rounded-[10px] bg-ink p-6 text-[13px] leading-6 text-stock">{code}</pre>
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-rule py-12">
      <div className="shell flex flex-wrap items-center justify-between gap-6 text-[14px] text-muted">
        <span className="flex items-center gap-2">
          <Mark /> Purser, on Celo
        </span>
        <span className="flex gap-6">
          <Link href="/new">Open a budget</Link>
          <a href="https://github.com/Spagero763/purser" target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a href="https://docs.self.xyz/docs/agent-id/overview/" target="_blank" rel="noreferrer">
            Self Agent ID
          </a>
        </span>
      </div>
    </footer>
  );
}
