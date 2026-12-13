"use client";

import type { ShoppingList, StoreScenario } from "@/lib/types";
import { ALL_CHAINS, CHAINS } from "@/lib/data/chains";
import { quoteBasket } from "@/lib/engine/optimizer";
import { chf } from "@/lib/format";

export function StoreCompare({ list, store }: { list: ShoppingList; store: StoreScenario }) {
  const quotes = ALL_CHAINS.map((c) => quoteBasket(list, c.id)).sort(
    (a, b) => a.subtotalChf - b.subtotalChf,
  );
  const maxVal = Math.max(...quotes.map((q) => q.subtotalChf), 1);
  const split = store.split;
  const economy = split ? store.primary.subtotalChf - split.totalChf : 0;

  return (
    <div className="space-y-4">
      <div className="card">
        <h3 className="text-lg font-bold text-ink-900">🛒 Magasin le moins cher (en 1 passage)</h3>
        <p className="mt-1 text-sm text-ink-500">
          Panier complet dans une seule enseigne qui propose tous tes articles.
        </p>
        <div className="mt-4 flex items-end justify-between rounded-xl bg-brand-50 p-4">
          <div>
            <div className="text-sm text-brand-700">{store.primary.chainName}</div>
            <div className="text-3xl font-extrabold text-brand-800">{chf(store.primary.subtotalChf)}</div>
            <div className="text-xs text-ink-500">
              {store.primary.coveredItems}/{store.primary.totalItems} articles
              {store.primary.missing.length > 0 && ` · manque : ${store.primary.missing.join(", ")}`}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 className="text-lg font-bold text-ink-900">Comparatif des enseignes</h3>
        <p className="mt-1 text-sm text-ink-500">Prix estimé du même panier par enseigne.</p>
        <div className="mt-4 space-y-2.5">
          {quotes.map((q) => {
            const incomplete = q.missing.length > 0;
            return (
              <div key={q.chain} className="flex items-center gap-3">
                <div className="w-20 shrink-0 text-sm font-medium text-ink-700">{q.chainName}</div>
                <div className="relative h-7 flex-1 overflow-hidden rounded-lg bg-ink-50">
                  <div
                    className={`h-full rounded-lg ${incomplete ? "bg-ink-200" : "bg-brand-400"}`}
                    style={{ width: `${(q.subtotalChf / maxVal) * 100}%` }}
                  />
                  <span className="absolute inset-y-0 right-2 flex items-center text-xs font-semibold text-ink-700">
                    {chf(q.subtotalChf)}
                    {incomplete && ` · −${q.missing.length} art.`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-ink-400">
          Barres grises = enseigne ne proposant pas toute la liste (prix du panier partiel).
        </p>
      </div>

      {split && (
        <div className="card">
          <h3 className="text-lg font-bold text-ink-900">🧠 Répartition maligne (économie maximale)</h3>
          <p className="mt-1 text-sm text-ink-500">
            Chaque article dans l'enseigne la moins chère. {split.storesToVisit} enseignes à visiter.
          </p>
          <div className="mt-4 space-y-3">
            {split.assignments.map((a) => (
              <div key={a.chain} className="rounded-xl border border-ink-100 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink-800">{a.chainName}</span>
                  <span className="font-bold text-brand-700">{chf(a.subtotalChf)}</span>
                </div>
                <div className="mt-1 text-xs text-ink-500">{a.items.join(" · ")}</div>
                {CHAINS[a.chain].notes && (
                  <div className="mt-1 text-[11px] italic text-ink-400">{CHAINS[a.chain].notes}</div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-brand-600 p-4 text-white">
            <span className="font-semibold">Total réparti</span>
            <div className="text-right">
              <div className="text-2xl font-extrabold">{chf(split.totalChf)}</div>
              {economy > 0 && <div className="text-xs opacity-90">soit {chf(economy)} de moins qu'en 1 magasin</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
