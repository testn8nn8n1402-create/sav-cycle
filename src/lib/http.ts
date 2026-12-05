import { NextResponse } from "next/server";
import { IcsError } from "./calendar/ics";

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(err: unknown): NextResponse {
  const status = (err as { status?: number })?.status;
  if (typeof status === "number" && ((status >= 400 && status < 500) || status === 503)) {
    return json({ error: (err as Error).message }, status);
  }
  if (err instanceof IcsError) return json({ error: err.message }, 422);
  console.error(err);
  return json({ error: "Oups, une erreur est survenue. Réessayez." }, 500);
}

const MAX_BODY = 10 * 1024 * 1024;

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) throw Object.assign(new Error("Requête trop volumineuse"), { status: 413 });
  const text = await req.text();
  if (text.length > MAX_BODY) throw Object.assign(new Error("Requête trop volumineuse"), { status: 413 });
  try {
    const data = JSON.parse(text || "{}");
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data as Record<string, unknown>;
  } catch {
    throw Object.assign(new Error("Requête invalide"), { status: 400 });
  }
}

export function adminTokenFrom(req: Request): string | null {
  return req.headers.get("x-admin-token");
}
