"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DayGrid } from "@/components/DayGrid";
import { adminTokenKey, api, writeLocal } from "@/lib/client";
import { addDays, daysBetween, todayIn, WEEKDAY_LABELS } from "@/lib/dates";
import type { Importance, SlotKind } from "@/lib/scheduler/types";

type PresetId = "noel" | "nouvelan" | "repas" | "anniv" | "weekend" | "autre";

interface Preset {
  id: PresetId;
  emoji: string;
  label: string;
  build: (today: string) => {
    title: string;
    windowStart: string;
    windowEnd: string;
    slot: SlotKind;
    durationDays: number;
    preferredWeekdays: number[];
    idealDates: string[];
  };
}

function seasonYear(today: string): number {
  const y = Number(today.slice(0, 4));
  return today.slice(5) > "12-26" ? y + 1 : y;
}

const maxDay = (a: string, b: string) => (a > b ? a : b);

const PRESETS: Preset[] = [
  {
    id: "noel",
    emoji: "🎄",
    label: "Noël",
    build: (today) => {
      const y = seasonYear(today);
      return {
        title: "Noël en famille",
        windowStart: maxDay(today, `${y}-12-18`),
        windowEnd: `${y + 1}-01-04`,
        slot: "journee",
        durationDays: 1,
        preferredWeekdays: [],
        idealDates: [`${y}-12-24`, `${y}-12-25`],
      };
    },
  },
  {
    id: "nouvelan",
    emoji: "🎆",
    label: "Nouvel An",
    build: (today) => {
      const y = seasonYear(today);
      return {
        title: "On fête la nouvelle année",
        windowStart: maxDay(today, `${y}-12-27`),
        windowEnd: `${y + 1}-01-17`,
        slot: "soir",
        durationDays: 1,
        preferredWeekdays: [5, 6],
        idealDates: [`${y}-12-31`],
      };
    },
  },
  {
    id: "repas",
    emoji: "🍽️",
    label: "Repas de famille",
    build: (today) => ({
      title: "Grand repas de famille",
      windowStart: addDays(today, 3),
      windowEnd: addDays(today, 45),
      slot: "midi",
      durationDays: 1,
      preferredWeekdays: [6, 0],
      idealDates: [],
    }),
  },
  {
    id: "anniv",
    emoji: "🎂",
    label: "Anniversaire",
    build: (today) => ({
      title: "Anniversaire surprise",
      windowStart: addDays(today, 3),
      windowEnd: addDays(today, 30),
      slot: "soir",
      durationDays: 1,
      preferredWeekdays: [5, 6],
      idealDates: [],
    }),
  },
  {
    id: "weekend",
    emoji: "🏡",
    label: "Week-end ensemble",
    build: (today) => ({
      title: "Week-end tous ensemble",
      windowStart: addDays(today, 7),
      windowEnd: addDays(today, 75),
      slot: "journee",
      durationDays: 2,
      preferredWeekdays: [6, 0],
      idealDates: [],
    }),
  },
  {
    id: "autre",
    emoji: "✨",
    label: "Autre",
    build: (today) => ({
      title: "",
      windowStart: addDays(today, 1),
      windowEnd: addDays(today, 30),
      slot: "soir",
      durationDays: 1,
      preferredWeekdays: [],
      idealDates: [],
    }),
  },
];

const SLOT_OPTIONS: { kind: SlotKind; label: string }[] = [
  { kind: "journee", label: "Toute la journée" },
  { kind: "midi", label: "Le midi" },
  { kind: "soir", label: "Le soir" },
  { kind: "custom", label: "Horaires précis" },
];

type DayFlag = "ideal" | "excluded";

interface Invitee {
  name: string;
  importance: Importance;
}

export function CreateEventForm() {
  const router = useRouter();
  const today = useMemo(() => todayIn("Europe/Paris"), []);
  const initial = PRESETS[0].build(today);

  const [preset, setPreset] = useState<PresetId>("noel");
  const [title, setTitle] = useState(initial.title);
  const [organizerName, setOrganizerName] = useState("");
  const [description, setDescription] = useState("");
  const [windowStart, setWindowStart] = useState(initial.windowStart);
  const [windowEnd, setWindowEnd] = useState(initial.windowEnd);
  const [slot, setSlot] = useState<SlotKind>(initial.slot);
  const [customStart, setCustomStart] = useState("19:00");
  const [customEnd, setCustomEnd] = useState("23:00");
  const [durationDays, setDurationDays] = useState(initial.durationDays);
  const [weekdays, setWeekdays] = useState<number[]>(initial.preferredWeekdays);
  const [flags, setFlags] = useState<Record<string, DayFlag>>(
    Object.fromEntries(initial.idealDates.map((d) => [d, "ideal" as DayFlag])),
  );
  const [invitees, setInvitees] = useState<Invitee[]>([
    { name: "", importance: "indispensable" },
    { name: "", importance: "important" },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function applyPreset(id: PresetId) {
    const p = PRESETS.find((x) => x.id === id)!.build(today);
    setPreset(id);
    setTitle(p.title);
    setWindowStart(p.windowStart);
    setWindowEnd(p.windowEnd);
    setSlot(p.slot);
    setDurationDays(p.durationDays);
    setWeekdays(p.preferredWeekdays);
    setFlags(Object.fromEntries(p.idealDates.map((d) => [d, "ideal" as DayFlag])));
  }

  const validWindow = windowStart && windowEnd && windowEnd >= windowStart && daysBetween(windowStart, windowEnd) <= 91;

  function cycleDay(day: string) {
    setFlags((prev) => {
      const next = { ...prev };
      if (!prev[day]) next[day] = "ideal";
      else if (prev[day] === "ideal") next[day] = "excluded";
      else delete next[day];
      return next;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const inWindow = (d: string) => d >= windowStart && d <= windowEnd;
      const res = await api<{ id: string; adminToken: string }>("/api/events", {
        body: {
          title,
          organizerName,
          description,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris",
          windowStart,
          windowEnd,
          slot: slot === "custom" ? { kind: "custom", start: customStart, end: customEnd } : { kind: slot },
          durationDays,
          preferredWeekdays: weekdays,
          idealDates: Object.keys(flags).filter((d) => flags[d] === "ideal" && inWindow(d)),
          excludedDates: Object.keys(flags).filter((d) => flags[d] === "excluded" && inWindow(d)),
          participants: [
            { name: organizerName, importance: "indispensable" },
            ...invitees.filter((i) => i.name.trim()),
          ],
        },
      });
      writeLocal(adminTokenKey("event", res.id), res.adminToken);
      router.push(`/e/${res.id}?nouveau=1`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="stack">
      <div className="card stack">
        <h2>1. Quel événement ?</h2>
        <div className="row">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip ${preset === p.id ? "on" : ""}`}
              onClick={() => applyPreset(p.id)}
            >
              {p.emoji} {p.label}
            </button>
          ))}
        </div>
        <div className="grid2">
          <label className="field">
            Nom de l&apos;événement
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80} placeholder="Noël chez Mamie" />
          </label>
          <label className="field">
            Votre prénom (organisateur)
            <input type="text" value={organizerName} onChange={(e) => setOrganizerName(e.target.value)} required maxLength={40} placeholder="Sam" />
          </label>
        </div>
        <label className="field">
          Un petit mot pour la famille (optionnel)
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="Cette année on aimerait tous se retrouver, dites-nous vos dispos !" />
        </label>
      </div>

      <div className="card stack">
        <h2>2. Quand, à peu près ?</h2>
        <div className="grid2">
          <label className="field">
            Au plus tôt le
            <input type="date" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} required />
          </label>
          <label className="field">
            Au plus tard le
            <input type="date" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} required />
          </label>
        </div>
        <div className="grid2">
          <label className="field">
            Moment de la journée
            <select value={slot} onChange={(e) => setSlot(e.target.value as SlotKind)}>
              {SLOT_OPTIONS.map((o) => (
                <option key={o.kind} value={o.kind}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Durée
            <select value={durationDays} onChange={(e) => setDurationDays(Number(e.target.value))}>
              <option value={1}>Un seul jour</option>
              <option value={2}>2 jours (un week-end)</option>
              <option value={3}>3 jours</option>
              <option value={4}>4 jours</option>
              <option value={7}>Une semaine</option>
            </select>
          </label>
        </div>
        {slot === "custom" && (
          <div className="grid2">
            <label className="field">
              De
              <input type="time" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
            </label>
            <label className="field">
              À
              <input type="time" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
            </label>
          </div>
        )}
        <div className="stack" style={{ gap: 6 }}>
          <span className="small" style={{ fontWeight: 600 }}>Jours préférés (bonus, pas obligatoire)</span>
          <div className="row">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                key={d}
                type="button"
                className={`chip ${weekdays.includes(d) ? "on" : ""}`}
                onClick={() => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))}
              >
                {WEEKDAY_LABELS[d]}
              </button>
            ))}
          </div>
        </div>
        {validWindow ? (
          <div className="stack" style={{ gap: 6 }}>
            <span className="small" style={{ fontWeight: 600 }}>
              Touchez un jour : ⭐ date idéale → ✕ impossible pour vous → normal
            </span>
            <DayGrid
              start={windowStart}
              end={windowEnd}
              onClick={cycleDay}
              className={(d) => (flags[d] === "ideal" ? "m-ideal" : flags[d] === "excluded" ? "m-off" : "")}
              sub={(d) => (flags[d] === "ideal" ? "⭐" : flags[d] === "excluded" ? "✕" : null)}
            />
          </div>
        ) : (
          <p className="error">Choisissez une période valide (3 mois maximum).</p>
        )}
      </div>

      <div className="card stack">
        <h2>3. Qui est invité ? <span className="muted small">(optionnel)</span></h2>
        <p className="muted small">
          Ajoutez les personnes ou les foyers. Ils pourront aussi s&apos;ajouter eux-mêmes avec le lien. « Indispensable » =
          on ne fait pas sans (ex. les grands-parents).
        </p>
        {invitees.map((inv, i) => (
          <div key={i} className="row" style={{ flexWrap: "nowrap" }}>
            <input
              type="text"
              placeholder={i === 0 ? "Mamie & Papi" : "Tonton Marc"}
              value={inv.name}
              maxLength={40}
              onChange={(e) => setInvitees((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
            />
            <select
              style={{ width: 170 }}
              value={inv.importance}
              onChange={(e) =>
                setInvitees((l) => l.map((x, j) => (j === i ? { ...x, importance: e.target.value as Importance } : x)))
              }
            >
              <option value="indispensable">Indispensable</option>
              <option value="important">Important</option>
              <option value="bonus">Si possible</option>
            </select>
          </div>
        ))}
        <div>
          <button type="button" className="small ghost" onClick={() => setInvitees((l) => [...l, { name: "", importance: "important" }])}>
            + Ajouter une personne
          </button>
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy || !validWindow}>
        {busy ? "Création…" : "Créer et obtenir le lien à partager →"}
      </button>
    </form>
  );
}
