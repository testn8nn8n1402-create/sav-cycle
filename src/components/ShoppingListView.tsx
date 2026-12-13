"use client";

import { useState } from "react";
import type { ShoppingList } from "@/lib/types";
import { qtyLabel } from "@/lib/format";

export function ShoppingListView({ list }: { list: ShoppingList }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const byCat = new Map<string, typeof list.items>();
  for (const it of list.items) {
    const arr = byCat.get(it.category) ?? [];
    arr.push(it);
    byCat.set(it.category, arr);
  }

  const total = list.items.length;
  const done = Object.values(checked).filter(Boolean).length;

  return (
    <div className="card">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-bold text-ink-900">Liste de courses</h3>
        <span className="text-sm text-ink-500">
          {done}/{total} coché{done > 1 ? "s" : ""}
        </span>
      </div>
      <div className="space-y-5">
        {[...byCat.entries()].map(([cat, items]) => (
          <div key={cat}>
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-brand-700">{cat}</div>
            <div className="space-y-1">
              {items.map((it) => {
                const on = !!checked[it.productId];
                return (
                  <label
                    key={it.productId}
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-ink-50"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-600"
                      checked={on}
                      onChange={() => setChecked((c) => ({ ...c, [it.productId]: !on }))}
                    />
                    <span className={`flex-1 text-sm ${on ? "text-ink-300 line-through" : "text-ink-800"}`}>
                      {it.name}
                    </span>
                    <span className="text-sm font-semibold text-ink-600">{it.packs}×</span>
                    <span className="w-24 text-right text-xs text-ink-400">
                      {qtyLabel(it.neededQty, it.unit)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
