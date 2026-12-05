import Link from "next/link";
import { ChallengeCatalog } from "./ChallengeCatalog";

export const metadata = { title: "Défis sur plusieurs jours — Tribu" };

export default function GrandsDefisPage() {
  return (
    <main className="container">
      <section className="hero simple">
        <p className="kicker">
          <Link href="/defis">← Défis en famille</Link>
        </p>
        <h1>Les grands défis sur plusieurs jours</h1>
        <p>
          Yes Week, calendrier de l&apos;Avent humain, roulette… Vos proches remplissent votre agenda avec un lien. Idéal à raconter
          ensuite, ou à filmer si vous en avez envie.
        </p>
      </section>
      <ChallengeCatalog />
    </main>
  );
}
