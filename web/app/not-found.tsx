import Link from "next/link";
import { Header } from "@/components/header";
import { Slots, Stamp } from "@/components/bits";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="shell grid min-h-[70vh] place-items-center text-center">
        <div>
          <Stamp kind="refused" />
          <h1 className="display mt-6 text-[44px] leading-tight">Nobody behind this page.</h1>
          <p className="mt-3 text-[16px] text-muted">Like an address with no person behind it, there is nothing to pay here.</p>
          <div className="mt-6 flex justify-center">
            <Slots used={3} limit={3} />
          </div>
          <Link href="/" className="mt-8 inline-block text-[15px]">
            Back to Purser
          </Link>
        </div>
      </main>
    </>
  );
}
