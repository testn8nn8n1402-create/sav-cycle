"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readRecent, type RecentItem } from "@/lib/client";
import { Icon } from "./Icon";

const HREF: Record<RecentItem["kind"], (id: string) => string> = {
  event: (id) => `/e/${id}`,
  defi: (id) => `/d/${id}`,
  famille: (id) => `/f/${id}`,
};

const KIND: Record<RecentItem["kind"], string> = { event: "Date à trouver", defi: "Défi", famille: "Défis en famille" };

/** « Pour reprendre là où vous en étiez » : ce qui a été ouvert sur cet appareil. */
export function RecentList() {
  const [items, setItems] = useState<RecentItem[]>([]);
  useEffect(() => setItems(readRecent()), []);
  if (items.length === 0) return null;
  return (
    <section className="section">
      <h2 style={{ marginBottom: 8 }}>Pour reprendre</h2>
      <div>
        {items.map((r) => (
          <Link key={`${r.kind}-${r.id}`} href={HREF[r.kind](r.id)} className="list-link">
            <span>
              {r.title}
              <span className="muted small" style={{ display: "block", fontWeight: 400 }}>
                {KIND[r.kind]}
              </span>
            </span>
            <Icon name="chevron" size={18} />
          </Link>
        ))}
      </div>
    </section>
  );
}
