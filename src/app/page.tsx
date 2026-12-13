"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadProfile } from "@/lib/profile";

export default function Home() {
  const router = useRouter();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (loadProfile()) {
      router.replace("/dashboard");
    } else {
      setChecked(true);
    }
  }, [router]);

  if (!checked) {
    return <div className="flex min-h-screen items-center justify-center text-ink-400">Chargement…</div>;
  }

  return (
    <main className="mx-auto max-w-3xl px-5 py-12">
      <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">
        🇨🇭 Suisse · pensé pour les étudiants
      </div>
      <h1 className="text-4xl font-extrabold leading-tight text-ink-900 sm:text-5xl">
        Mange bien, dépense moins.
      </h1>
      <p className="mt-4 text-lg text-ink-600">
        SAV Cycle planifie tes repas de la semaine, construit ta liste de courses et trouve{" "}
        <strong className="text-ink-800">où et quand acheter</strong> au meilleur prix en Suisse — selon ton budget,
        ton équipement de cuisine et là où tu habites.
      </p>

      <ul className="mt-6 space-y-2 text-ink-700">
        <li>🍝 Un menu complet pour 7 jours, adapté à tes plaques, ton four et ton micro-ondes.</li>
        <li>🛒 La liste de courses optimisée : magasin le moins cher ou livraison, frais de port compris.</li>
        <li>🕑 Le meilleur moment pour faire les courses (Aktions, démarques, discounters).</li>
        <li>📧 Reçois ta liste par email, le jour que tu choisis.</li>
      </ul>

      <div className="mt-8 flex flex-wrap gap-3">
        <button className="btn-primary px-6 py-3 text-base" onClick={() => router.push("/onboarding")}>
          Commencer — c'est gratuit
        </button>
      </div>

      <p className="mt-10 text-xs text-ink-400">
        Prix basés sur un jeu de données suisse représentatif (pas de prix officiels en temps réel). Aucune donnée
        n'est envoyée : ton profil reste dans ton navigateur.
      </p>
    </main>
  );
}
