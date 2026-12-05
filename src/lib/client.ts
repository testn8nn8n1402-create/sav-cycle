"use client";

import { platform } from "./platform";

/** Petits utilitaires côté navigateur : jetons mémorisés et appels API. */

export function adminTokenKey(kind: "event" | "defi" | "famille", id: string) {
  return `tribu:${kind}:${id}:admin`;
}

export function meKey(kind: "event" | "defi" | "famille", id: string) {
  return `tribu:${kind}:${id}:me`;
}

export function readLocal<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* navigation privée : tant pis */
  }
}

/**
 * Récupère le jeton organisateur depuis l'URL (?admin=…) ou le stockage local,
 * le mémorise et le retire de la barre d'adresse.
 */
export function takeAdminToken(kind: "event" | "defi" | "famille", id: string): string | null {
  if (typeof window === "undefined") return null;
  const params = platform.search();
  const fromUrl = params.get("admin");
  if (fromUrl) {
    writeLocal(adminTokenKey(kind, id), fromUrl);
    params.delete("admin");
    platform.replaceSearch(params);
    return fromUrl;
  }
  return readLocal<string>(adminTokenKey(kind, id));
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  const res = await fetch(path, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Erreur ${res.status}`);
  return data as T;
}

export function whatsappLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export type RecentKind = "event" | "defi" | "famille";

export interface RecentItem {
  kind: RecentKind;
  id: string;
  title: string;
  at: string;
}

const RECENT_KEY = "tribu:recent";

/** Retient les événements et carnets ouverts sur cet appareil, pour les retrouver depuis l'accueil. */
export function rememberRecent(kind: RecentKind, id: string, title: string) {
  const list = (readLocal<RecentItem[]>(RECENT_KEY) ?? []).filter((r) => !(r.kind === kind && r.id === id));
  writeLocal(RECENT_KEY, [{ kind, id, title, at: new Date().toISOString() }, ...list].slice(0, 12));
}

export function readRecent(): RecentItem[] {
  return readLocal<RecentItem[]>(RECENT_KEY) ?? [];
}
