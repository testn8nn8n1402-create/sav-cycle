import type { Store } from "../src/lib/store";

/** Stockage de la démo : localStorage du navigateur (ou mémoire si indisponible). */
const PREFIX = "tribu-demo2:";
const memory = new Map<string, string>();

function storage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  try {
    const s = window.localStorage;
    s.setItem(`${PREFIX}test`, "1");
    s.removeItem(`${PREFIX}test`);
    return s;
  } catch {
    return {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => void memory.set(k, v),
      removeItem: (k) => void memory.delete(k),
    };
  }
}

const s = storage();

function read<T>(key: string): T | null {
  const raw = s.getItem(PREFIX + key);
  return raw ? (JSON.parse(raw) as T) : null;
}

function write(key: string, value: unknown) {
  s.setItem(PREFIX + key, JSON.stringify(value));
}

const store: Store = {
  async getJSON<T>(key: string) {
    return read<T>(key);
  },
  async setJSON(key, value) {
    write(key, value);
  },
  async hGetAll<T>(key: string) {
    return read<Record<string, T>>(key) ?? {};
  },
  async hGet<T>(key: string, field: string) {
    return (read<Record<string, T>>(key) ?? {})[field] ?? null;
  },
  async hSet(key, field, value) {
    const all = read<Record<string, unknown>>(key) ?? {};
    all[field] = value;
    write(key, all);
  },
  async hDel(key, field) {
    const all = read<Record<string, unknown>>(key) ?? {};
    delete all[field];
    write(key, all);
  },
};

export function getStore(): Store {
  return store;
}

export function isSeeded(): boolean {
  return s.getItem(`${PREFIX}seeded`) === "1";
}

export function markSeeded() {
  s.setItem(`${PREFIX}seeded`, "1");
}

export function resetDemo() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("tribu")) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    memory.clear();
  }
}
