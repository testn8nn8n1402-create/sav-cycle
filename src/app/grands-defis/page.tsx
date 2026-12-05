import Link from "next/link";
import { Icon } from "@/components/Icon";
import { ChallengeCatalog } from "./ChallengeCatalog";

export const metadata = { title: "Défis sur plusieurs jours — Tribu" };

export default function GrandsDefisPage() {
  return (
    <main className="container narrow">
      <section className="hero simple">
        <Link href="/defis" className="back">
          <Icon name="back" size={18} />
          Défis en famille
        </Link>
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
