"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readRecent, type RecentItem } from "@/lib/client";

const HREF: Record<RecentItem["kind"], (id: string) => string> = {
  event: (id) => `/e/${id}`,
  defi: (id) => `/d/${id}`,
  famille: (id) => `/f/${id}`,
};

const ICON: Record<RecentItem["kind"], string> = { event: "📅", defi: "🗓️", famille: "🎲" };

/** « Pour reprendre là où vous en étiez » : ce qui a été ouvert sur cet appareil. */
export function RecentList() {
  const [items, setItems] = useState<RecentItem[]>([]);
  useEffect(() => setItems(readRecent()), []);
  if (items.length === 0) return null;
  return (
    <section className="card stack">
      <h2>Pour reprendre</h2>
      <div className="stack" style={{ gap: 8 }}>
        {items.map((r) => (
          <Link key={`${r.kind}-${r.id}`} href={HREF[r.kind](r.id)} className="list-link">
            <span aria-hidden>{ICON[r.kind]}</span>
            <span>{r.title}</span>
            <span aria-hidden className="chev">
              ›
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
