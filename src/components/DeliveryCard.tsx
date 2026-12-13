"use client";

import type { OptimizationResult } from "@/lib/types";
import { EXTERNAL_DELIVERY_NOTE } from "@/lib/data/chains";
import { chf, capitalize } from "@/lib/format";

export function DeliveryCard({ opt }: { opt: OptimizationResult }) {
  const d = opt.delivery;
  const storeBest = opt.store.primary.subtotalChf;

  return (
    <div className="space-y-4">
      <div
        className={`card border-2 ${
          opt.recommendation === "livraison" ? "border-brand-400 bg-brand-50" : "border-ink-200"
        }`}
      >
        <div className="text-xs font-bold uppercase tracking-wide text-ink-400">Notre recommandation</div>
        <div className="mt-1 text-xl font-extrabold text-ink-900">
          {opt.recommendation === "livraison" ? "🚚 Livraison à domicile" : "🏪 Courses en magasin"}
        </div>
        <p className="mt-2 text-sm text-ink-600">{opt.reasoning}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card">
          <div className="text-sm font-bold text-ink-900">🏪 En magasin</div>
          <div className="mt-2 text-2xl font-extrabold text-ink-800">{chf(storeBest)}</div>
          <div className="text-xs text-ink-500">{opt.store.primary.chainName} · aucun frais · à toi de te déplacer</div>
          {opt.store.split && (
            <div className="mt-2 text-xs text-ink-500">
              ou {chf(opt.store.split.totalChf)} en répartissant sur {opt.store.split.storesToVisit} enseignes
            </div>
          )}
        </div>

        <div className="card">
          <div className="text-sm font-bold text-ink-900">🚚 Livraison</div>
          {d ? (
            <>
              <div className="mt-2 text-2xl font-extrabold text-ink-800">{chf(d.totalChf)}</div>
              <div className="text-xs text-ink-500">
                {d.provider} · panier {chf(d.subtotalChf)} + frais {chf(d.deliveryFeeChf)}
              </div>
              <ul className="mt-3 space-y-1 text-xs text-ink-600">
                <li>
                  📅 Réception : <strong>{capitalize(d.nextDeliveryDay)}</strong> (délai {d.leadTimeDays}j après commande)
                </li>
                {d.freeThresholdChf !== null && (
                  <li>
                    {d.deliveryFeeChf === 0
                      ? "✅ Livraison offerte (seuil atteint)"
                      : `🎁 Livraison offerte dès ${chf(d.freeThresholdChf)}`}
                  </li>
                )}
                {d.amountToFreeChf !== null && (
                  <li className="text-amber-600">+ {chf(d.amountToFreeChf)} pour la livraison gratuite</li>
                )}
                {!d.meetsMinOrder && <li className="text-amber-600">⚠️ Sous le minimum de commande</li>}
              </ul>
            </>
          ) : (
            <p className="mt-2 text-sm text-ink-500">
              Aucune enseigne ne livre toute ta liste pour l'instant. Passe en magasin.
            </p>
          )}
        </div>
      </div>

      <p className="text-xs text-ink-400">ℹ️ {EXTERNAL_DELIVERY_NOTE}</p>
    </div>
  );
}
