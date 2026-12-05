/** Exemples pré-remplis de la démo. */
import { adminTokenKey, meKey, writeLocal } from "../src/lib/client";
import { getStore } from "./store";
import { addDays, todayIn } from "../src/lib/dates";
import { handleApi } from "./api";

export interface DemoLinks {
  noel: string;
  famille: string;
  yesWeek: string;
  roulette: string;
  avent: string;
}

const LINKS_KEY = "tribu-demo2:links";

async function call<T>(path: string, method: string, payload?: unknown, admin?: string): Promise<T> {
  const res = await handleApi(path, {
    method,
    headers: admin ? { "x-admin-token": admin } : {},
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path}: ${data.error}`);
  return data as T;
}

interface Created {
  id: string;
  adminToken: string;
}

async function seedNoel(): Promise<string> {
  const ev = await call<Created>("/api/events", "POST", {
    title: "Noël 2026 chez Mamie",
    organizerName: "Sam",
    description: "Cette année on essaie de tous se retrouver 🎄",
    timezone: "Europe/Paris",
    windowStart: "2026-12-19",
    windowEnd: "2026-12-30",
    slot: { kind: "journee" },
    durationDays: 1,
    idealDates: ["2026-12-24", "2026-12-25"],
    excludedDates: [],
    participants: [
      { name: "Sam", importance: "indispensable" },
      { name: "Mamie & Papi", importance: "indispensable" },
      { name: "Tonton Marc", importance: "important" },
      { name: "Léa & Hugo", importance: "important" },
      { name: "Cousine Inès", importance: "bonus" },
      { name: "Famille Martin", importance: "important" },
      { name: "Parrain Jo", importance: "bonus" },
    ],
  });
  writeLocal(adminTokenKey("event", ev.id), ev.adminToken);
  const view = await call<{ participants: { id: string; name: string }[] }>(`/api/events/${ev.id}`, "GET", undefined, ev.adminToken);
  const ids = Object.fromEntries(view.participants.map((p) => [p.name, p.id]));
  const off = (...d: number[]) => Object.fromEntries(d.map((x) => [`2026-12-${x}`, "off"]));
  const fill = (name: string, marks: Record<string, string>) =>
    call(`/api/events/${ev.id}/participants`, "POST", { participantId: ids[name], marks }, ev.adminToken);
  await fill("Sam", off(19, 20));
  await fill("Mamie & Papi", { ...off(21, 22, 30), "2026-12-26": "ideal" });
  await fill("Tonton Marc", { ...off(24, 25, 26, 19, 29), "2026-12-27": "maybe" });
  await fill("Léa & Hugo", off(23, 27, 28, 29, 30));
  await fill("Cousine Inès", off(26, 27, 28));
  await fill("Famille Martin", off(24, 25, 21, 23, 30));
  // "Parrain Jo" n'a pas encore répondu : la démo montre le rappel.
  return `/e/${ev.id}`;
}

async function seedChallenge(
  formatId: string,
  creatorName: string,
  startDate: string,
  days: number,
  entries: { from: string; text?: string; practical?: string; preferredDay?: string | null }[],
): Promise<Created> {
  const c = await call<Created>("/api/defis", "POST", { formatId, creatorName, startDate, days, timezone: "Europe/Paris" });
  writeLocal(adminTokenKey("defi", c.id), c.adminToken);
  for (const e of entries) await call(`/api/defis/${c.id}/entries`, "POST", e);
  return c;
}

export async function seedDemo(): Promise<DemoLinks> {
  const today = todayIn("Europe/Paris");
  const day = (n: number) => addDays(today, n);

  const noel = await seedNoel();

  const yes = await seedChallenge("yes-week", "Sam", day(-1), 7, [
    { from: "Maman", text: "Viens courir 5 km avec moi à 7 h du matin", preferredDay: day(-1) },
    { from: "Léa", text: "Laisse-moi choisir ta tenue pour toute la journée", preferredDay: day(0) },
    { from: "Hugo", text: "Karaoké : tu chantes la chanson que je choisis, devant tout le monde", practical: "Samedi soir au bar d'à côté", preferredDay: day(0) },
    { from: "Mamie", text: "Tu viens m'aider à faire 3 fournées de bredele", preferredDay: day(1) },
    { from: "Tonton Marc", text: "Tu goûtes le plat le plus épicé du resto indien", preferredDay: day(2) },
    { from: "Inès", text: "Tu dis oui au premier inconnu qui te propose une partie d'échecs au parc" },
    { from: "Papa", text: "Tu laves la voiture… à la main, avec le sourire", preferredDay: day(4) },
  ]);
  await call(`/api/defis/${yes.id}`, "PATCH", { action: "done", entryId: (await firstEntryId(yes)) ?? "", done: true }, yes.adminToken).catch(() => undefined);

  const roulette = await seedChallenge("roulette-tribu", "Sam", day(0), 5, [
    { from: "Mamie" },
    { from: "Léa" },
    { from: "Tonton Marc" },
    { from: "Inès", text: "On refait la photo de nous deux enfants, au même endroit" },
  ]);

  const avent = await seedChallenge("avent-humain", "Sam", "2026-12-01", 24, [
    { from: "Maman", text: "Petit-déj au lit + le vieux pull de Noël ressorti du grenier", preferredDay: "2026-12-01" },
    { from: "Léa", text: "Une lettre écrite à la main, à ouvrir devant la caméra", preferredDay: "2026-12-02" },
    { from: "Hugo", text: "Place pour le match de dimanche (chut !)", practical: "Garde ton dimanche après-midi", preferredDay: "2026-12-04" },
    { from: "Mamie", text: "Atelier bredele chez moi, tablier fourni", preferredDay: "2026-12-06" },
    { from: "Tonton Marc", text: "Balade en 2CV dans les illuminations", practical: "Sois prêt à 18 h", preferredDay: "2026-12-12" },
    { from: "Inès", text: "Soirée films de Noël avec plaid et chocolat chaud", preferredDay: "2026-12-20" },
  ]);

  const famille = await seedFamily(today);

  const links: DemoLinks = {
    noel,
    famille,
    yesWeek: `/d/${yes.id}`,
    roulette: `/d/${roulette.id}`,
    avent: `/d/${avent.id}`,
  };
  writeLocal(LINKS_KEY, links);
  return links;
}

/** Carnet de défis de la famille Martin : 3 jours de suite déjà réussis, des idées proposées. */
async function seedFamily(today: string): Promise<string> {
  const b = await call<Created>("/api/familles", "POST", { familyName: "La famille Martin", creatorName: "Sam", timezone: "Europe/Paris" });
  writeLocal(adminTokenKey("famille", b.id), b.adminToken);
  writeLocal(meKey("famille", b.id), "Sam");
  for (const name of ["Mamie", "Papi", "Léa", "Hugo", "Tonton Marc"]) {
    await call(`/api/familles/${b.id}`, "POST", { action: "join", name });
  }
  const store = getStore();
  const done = (challengeId: string, daysAgo: number, by: string[]) =>
    store.hSet(`famille:${b.id}:done`, challengeId, {
      challengeId,
      by,
      day: addDays(today, -daysAgo),
      at: `${addDays(today, -daysAgo)}T18:00:00.000Z`,
    });
  await done("noel-1", 3, ["Sam", "Léa", "Mamie"]);
  await done("anciens-2", 2, ["Mamie", "Hugo"]);
  await done("sans-ecrans-1", 1, ["Sam", "Léa", "Hugo", "Papi"]);
  await done("noel-3", 1, ["Tonton Marc", "Léa"]);
  await call(`/api/familles/${b.id}`, "POST", { action: "propose", from: "Léa", to: "Papi", text: "Papi m'apprend à faire la pâte à crêpes" });
  await call(`/api/familles/${b.id}`, "POST", { action: "propose", from: "Mamie", to: null, text: "Tout le monde vient à la messe de minuit" });
  return `/f/${b.id}`;
}

async function firstEntryId(c: Created): Promise<string | null> {
  const view = await call<{ agenda: { entries: { id: string }[] }[] }>(`/api/defis/${c.id}`, "GET", undefined, c.adminToken);
  return view.agenda[0]?.entries[0]?.id ?? null;
}

export function readLinks(): DemoLinks | null {
  try {
    const raw = window.localStorage.getItem(LINKS_KEY);
    return raw ? (JSON.parse(raw) as DemoLinks) : null;
  } catch {
    return null;
  }
}
