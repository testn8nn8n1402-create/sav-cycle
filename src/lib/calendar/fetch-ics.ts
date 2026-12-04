import { lookup } from "node:dns/promises";
import net from "node:net";
import { IcsError } from "./ics";

const MAX_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 4;

/** webcal:// → https://, espaces retirés. */
export function normalizeCalendarUrl(raw: string): URL {
  const trimmed = raw.trim().replace(/^webcals?:\/\//i, "https://");
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new IcsError("Ce lien n'est pas valide. Copiez l'adresse complète (elle commence par https:// ou webcal://).");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new IcsError("Seuls les liens https:// ou webcal:// sont acceptés.");
  }
  if (url.username || url.password) throw new IcsError("Ce lien n'est pas accepté.");

  // Erreur fréquente : le lien "intégrer" ou "public HTML" de Google au lieu de l'adresse iCal.
  if (url.hostname === "calendar.google.com" && !url.pathname.endsWith(".ics")) {
    throw new IcsError(
      "C'est le lien d'affichage de Google Agenda. Il faut l'« Adresse secrète au format iCal » (elle finit par .ics) : Paramètres > votre agenda > Intégrer l'agenda.",
    );
  }
  return url;
}

function isPrivateAddress(address: string): boolean {
  if (net.isIPv4(address)) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const lower = address.toLowerCase();
  if (lower.startsWith("::ffff:")) return isPrivateAddress(lower.slice(7));
  return (
    lower === "::" ||
    lower === "::1" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80") ||
    lower.startsWith("ff")
  );
}

/** Empêche d'utiliser l'app pour atteindre le réseau interne du serveur. */
async function assertPublicHost(url: URL): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    throw new IcsError("Ce lien n'est pas accepté.");
  }
  const addresses = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new IcsError("Impossible de joindre ce site. Vérifiez le lien.");
  if (addresses.some((a) => isPrivateAddress(a.address))) throw new IcsError("Ce lien n'est pas accepté.");
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new IcsError("Cet agenda est trop volumineux.");
    }
    chunks.push(value);
  }
  return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

/** Télécharge un agenda .ics depuis un lien public ou secret (Google, iCloud, Outlook…). */
export async function fetchIcs(rawUrl: string): Promise<string> {
  let url = normalizeCalendarUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url);
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: "text/calendar, text/plain;q=0.9, */*;q=0.5", "User-Agent": "TribuCalendarImport/1.0" },
        cache: "no-store",
      });
    } catch {
      throw new IcsError("Le site de l'agenda ne répond pas. Réessayez dans un instant.");
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new IcsError("Le lien redirige vers une adresse inconnue.");
      url = new URL(location, url);
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new IcsError("Ce lien n'est pas accepté.");
      continue;
    }
    if (res.status === 404 || res.status === 403 || res.status === 401) {
      throw new IcsError(
        "L'agenda n'est pas accessible avec ce lien. Pour Google, utilisez l'« Adresse secrète au format iCal » (pas l'adresse publique).",
      );
    }
    if (!res.ok) throw new IcsError(`Le site de l'agenda a répondu une erreur (${res.status}).`);
    const text = await readLimited(res);
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2048))) {
      throw new IcsError("Ce lien ne renvoie pas un agenda au format iCal (.ics).");
    }
    return text;
  }
  throw new IcsError("Trop de redirections.");
}
