"use client";

import type { BestTimeTip } from "@/lib/types";

export function TimingTips({ tips }: { tips: BestTimeTip[] }) {
  return (
    <div className="space-y-3">
      <div className="card bg-gradient-to-br from-brand-600 to-brand-700 text-white">
        <h3 className="text-lg font-bold">🕑 Le meilleur moment pour faire tes courses</h3>
        <p className="mt-1 text-sm opacity-90">
          Astuces calées sur le marché suisse pour payer moins, surtout quand on est étudiant.
        </p>
      </div>
      {tips.map((t, i) => (
        <div key={i} className="card">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-bold text-ink-900">{t.title}</div>
              <div className="mt-1 text-sm text-ink-600">{t.detail}</div>
            </div>
            <div className="shrink-0 rounded-lg bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700">
              {t.when}
            </div>
          </div>
          {t.savingHint && (
            <div className="mt-2 inline-block rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
              💰 {t.savingHint}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
