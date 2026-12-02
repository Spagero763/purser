import { Architecture } from "@/components/architecture";
import { Case } from "@/components/case";
import { Developers, Footer } from "@/components/developers";
import { Header } from "@/components/header";
import { Hero } from "@/components/hero";
import { How } from "@/components/how";
import { Live } from "@/components/ledger";
import { Phone } from "@/components/phone";
import { Proof } from "@/components/proof";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <Case />
        <How />
        <Architecture />
        <Live />
        <Phone />
        <Proof />
        <Developers />
      </main>
      <Footer />
    </>
  );
}
