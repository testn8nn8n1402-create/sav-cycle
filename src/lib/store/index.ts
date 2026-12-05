import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Stockage clé/valeur minimal.
 * - Par défaut : fichiers JSON dans `.data/` (local, serveur classique).
 * - Si UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN sont définis : Upstash Redis (Vercel, serverless).
 *
 * Les "hash" servent à stocker une collection (ex. les réponses des participants) où chaque
 * entrée s'écrit indépendamment : deux personnes qui répondent en même temps ne s'écrasent pas.
 */
export interface Store {
  getJSON<T>(key: string): Promise<T | null>;
  setJSON(key: string, value: unknown): Promise<void>;
  hGetAll<T>(key: string): Promise<Record<string, T>>;
  hGet<T>(key: string, field: string): Promise<T | null>;
  hSet(key: string, field: string, value: unknown): Promise<void>;
  hDel(key: string, field: string): Promise<void>;
}

const ONE_YEAR_SECONDS = 365 * 24 * 3600;

class FileStore implements Store {
  private locks = new Map<string, Promise<unknown>>();

  constructor(private dir: string) {}

  private file(key: string): string {
    const safe = key.replace(/[^a-zA-Z0-9_-]/g, "_");
    return path.join(this.dir, `${safe}.json`);
  }

  private async read<T>(key: string): Promise<T | null> {
    try {
      const raw = await fs.readFile(this.file(key), "utf8");
      return JSON.parse(raw) as T;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  private async write(key: string, value: unknown): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    const target = this.file(key);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(value), "utf8");
    await fs.rename(tmp, target);
  }

  /** Sérialise les lectures/écritures d'une même clé dans ce processus. */
  private withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    const next = previous.then(fn, fn);
    this.locks.set(
      key,
      next.catch(() => undefined),
    );
    return next;
  }

  getJSON<T>(key: string) {
    return this.read<T>(key);
  }

  setJSON(key: string, value: unknown) {
    return this.withLock(key, () => this.write(key, value));
  }

  async hGetAll<T>(key: string) {
    return (await this.read<Record<string, T>>(key)) ?? {};
  }

  async hGet<T>(key: string, field: string) {
    const all = await this.hGetAll<T>(key);
    return all[field] ?? null;
  }

  hSet(key: string, field: string, value: unknown) {
    return this.withLock(key, async () => {
      const all = (await this.read<Record<string, unknown>>(key)) ?? {};
      all[field] = value;
      await this.write(key, all);
    });
  }

  hDel(key: string, field: string) {
    return this.withLock(key, async () => {
      const all = (await this.read<Record<string, unknown>>(key)) ?? {};
      delete all[field];
      await this.write(key, all);
    });
  }
}

class UpstashStore implements Store {
  constructor(
    private url: string,
    private token: string,
  ) {}

  private async command<T>(args: (string | number)[]): Promise<T> {
    const res = await fetch(this.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Upstash ${args[0]} a échoué (${res.status})`);
    const data = (await res.json()) as { result: T; error?: string };
    if (data.error) throw new Error(`Upstash: ${data.error}`);
    return data.result;
  }

  async getJSON<T>(key: string) {
    const raw = await this.command<string | null>(["GET", key]);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async setJSON(key: string, value: unknown) {
    await this.command(["SET", key, JSON.stringify(value), "EX", ONE_YEAR_SECONDS]);
  }

  async hGetAll<T>(key: string) {
    const flat = await this.command<string[]>(["HGETALL", key]);
    const out: Record<string, T> = {};
    for (let i = 0; i + 1 < flat.length; i += 2) out[flat[i]] = JSON.parse(flat[i + 1]) as T;
    return out;
  }

  async hGet<T>(key: string, field: string) {
    const raw = await this.command<string | null>(["HGET", key, field]);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async hSet(key: string, field: string, value: unknown) {
    await this.command(["HSET", key, field, JSON.stringify(value)]);
    await this.command(["EXPIRE", key, ONE_YEAR_SECONDS]);
  }

  async hDel(key: string, field: string) {
    await this.command(["HDEL", key, field]);
  }
}

let instance: Store | null = null;

export function getStore(): Store {
  if (instance) return instance;
  // Noms donnés par Upstash, ou par l'intégration Upstash de Vercel (KV_REST_API_*).
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    // Sur Vercel, le disque est en lecture seule : sans base Upstash, rien ne pourrait être enregistré.
    if (process.env.VERCEL) {
      throw Object.assign(
        new Error("Tribu n'a pas encore de base de données. Dans Vercel : Storage, Upstash Redis, Connect, puis Redeploy."),
        { status: 503 },
      );
    }
    instance = new FileStore(process.env.DATA_DIR ?? path.join(process.cwd(), ".data"));
    return instance;
  }
  instance = new UpstashStore(url, token);
  return instance;
}

/** Pour les tests. */
export function createFileStore(dir: string): Store {
  return new FileStore(dir);
}
