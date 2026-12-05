"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DayGrid } from "@/components/DayGrid";
import { adminTokenKey, api, writeLocal } from "@/lib/client";
import { addDays, daysBetween, formatDayLong, todayIn } from "@/lib/dates";
import type { SlotKind } from "@/lib/scheduler/types";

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
];

interface Invitee {
  name: string;
  star: boolean;
}

type Step = 1 | 2 | 3;

const STEP_LABELS = ["Quoi ?", "Quand ?", "Qui ?"];

export function CreateEventForm() {
  const router = useRouter();
  const today = useMemo(() => todayIn("Europe/Paris"), []);
  const initial = PRESETS[0].build(today);

  const [step, setStep] = useState<Step>(1);
  const [preset, setPreset] = useState<PresetId>("noel");
  const [title, setTitle] = useState(initial.title);
  const [organizerName, setOrganizerName] = useState("");
  const [windowStart, setWindowStart] = useState(initial.windowStart);
  const [windowEnd, setWindowEnd] = useState(initial.windowEnd);
  const [slot, setSlot] = useState<SlotKind>(initial.slot);
  const [durationDays, setDurationDays] = useState(initial.durationDays);
  const [weekdays, setWeekdays] = useState<number[]>(initial.preferredWeekdays);
  const [ideal, setIdeal] = useState<string[]>(initial.idealDates);
  const [invitees, setInvitees] = useState<Invitee[]>([
    { name: "", star: true },
    { name: "", star: false },
    { name: "", star: false },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function choosePreset(id: PresetId) {
    const p = PRESETS.find((x) => x.id === id)!.build(today);
    setPreset(id);
    setTitle(p.title);
    setWindowStart(p.windowStart);
    setWindowEnd(p.windowEnd);
    setSlot(p.slot);
    setDurationDays(p.durationDays);
    setWeekdays(p.preferredWeekdays);
    setIdeal(p.idealDates);
    setStep(2);
  }

  const validWindow = Boolean(windowStart && windowEnd && windowEnd >= windowStart && daysBetween(windowStart, windowEnd) <= 91);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!organizerName.trim()) {
      setError("Écrivez votre prénom.");
      return;
    }
    setBusy(true);
    try {
      const inWindow = (d: string) => d >= windowStart && d <= windowEnd;
      const res = await api<{ id: string; adminToken: string }>("/api/events", {
        body: {
          title: title.trim() || "On se voit quand ?",
          organizerName,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris",
          windowStart,
          windowEnd,
          slot: { kind: slot },
          durationDays,
          preferredWeekdays: weekdays,
          idealDates: ideal.filter(inWindow),
          excludedDates: [],
          participants: [
            { name: organizerName, importance: "indispensable" },
            ...invitees.filter((i) => i.name.trim()).map((i) => ({ name: i.name, importance: i.star ? "indispensable" : "important" })),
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

  const current = PRESETS.find((p) => p.id === preset)!;

  return (
    <form onSubmit={submit} className="stack">
      <ol className="stepper" aria-label={`Étape ${step} sur 3`}>
        {STEP_LABELS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "on" : "";
          return (
            <li key={label} className={state} aria-current={n === step ? "step" : undefined}>
              <span className="num">{n < step ? "✓" : n}</span>
              <span className="label">{label}</span>
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <div className="card stack">
          <h2>Qu&apos;est-ce qu&apos;on organise ?</h2>
          <div className="tile-grid">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className={`tile ${preset === p.id ? "on" : ""}`} onClick={() => choosePreset(p.id)}>
                <span className="tile-emoji" aria-hidden>
                  {p.emoji}
                </span>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="card stack">
          <h2>
            {current.emoji} Entre quelles dates ?
          </h2>
          <p className="muted">Tribu cherchera le meilleur jour dans cette période.</p>
          <div className="grid2">
            <label className="field">
              À partir du
              <input type="date" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} required />
            </label>
            <label className="field">
              Jusqu&apos;au
              <input type="date" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} required />
            </label>
          </div>
          {validWindow ? (
            <p className="summary">
              <span aria-hidden style={{ fontSize: "1.4rem" }}>
                🗓️
              </span>
              <span>
              Entre le <strong>{formatDayLong(windowStart)}</strong> et le <strong>{formatDayLong(windowEnd)}</strong>
              {ideal.length > 0 && (
                <>
                  , si possible le <strong>{ideal.map((d) => formatDayLong(d)).join(" ou le ")}</strong>
                </>
              )}
              .
              </span>
            </p>
          ) : (
            <p className="error">La date de fin doit être après la date de début (3 mois au maximum).</p>
          )}

          <details className="more">
            <summary>Plus de choix (moment de la journée, durée, jour idéal)</summary>
            <div className="stack" style={{ marginTop: 12 }}>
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
                    <option value={7}>Une semaine</option>
                  </select>
                </label>
              </div>
              {validWindow && (
                <div className="stack" style={{ gap: 6 }}>
                  <span style={{ fontWeight: 700, color: "var(--ink-soft)" }}>Le jour idéal pour vous (touchez pour mettre une étoile ⭐)</span>
                  <DayGrid
                    start={windowStart}
                    end={windowEnd}
                    onClick={(d) => setIdeal((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d]))}
                    className={(d) => (ideal.includes(d) ? "m-ideal" : "")}
                    sub={(d) => (ideal.includes(d) ? "⭐" : null)}
                  />
                </div>
              )}
            </div>
          </details>

          <div className="nav-buttons">
            <button type="button" className="ghost" onClick={() => setStep(1)}>
              ← Retour
            </button>
            <button type="button" disabled={!validWindow} onClick={() => setStep(3)}>
              Continuer →
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="card stack">
          <h2>Qui est invité ?</h2>
          <label className="field">
            Votre prénom
            <input type="text" value={organizerName} onChange={(e) => setOrganizerName(e.target.value)} maxLength={40} placeholder="Ex. Sam" autoFocus />
          </label>
          <label className="field">
            Le nom de la fête
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Ex. Noël chez Mamie" />
          </label>

          <div className="stack" style={{ gap: 8 }}>
            <span style={{ fontWeight: 700, color: "var(--ink-soft)" }}>Les invités (une personne ou un couple par ligne)</span>
            <p className="muted small" style={{ margin: 0 }}>
              ⭐ = la fête ne se fait pas sans cette personne (les grands-parents, par exemple). Vous pourrez ajouter du monde plus
              tard, et chacun peut aussi s&apos;ajouter avec le lien.
            </p>
            {invitees.map((inv, i) => (
              <div key={i} className="invitee">
                <input
                  type="text"
                  placeholder={["Ex. Mamie et Papi", "Ex. Tonton Marc", "Ex. Léa et Hugo"][i] ?? "Prénom"}
                  value={inv.name}
                  maxLength={40}
                  onChange={(e) => setInvitees((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                />
                <button
                  type="button"
                  className={`star ${inv.star ? "on" : ""}`}
                  aria-pressed={inv.star}
                  title="Doit absolument venir"
                  onClick={() => setInvitees((l) => l.map((x, j) => (j === i ? { ...x, star: !x.star } : x)))}
                >
                  {inv.star ? "⭐" : "☆"}
                </button>
              </div>
            ))}
            <button type="button" className="ghost" onClick={() => setInvitees((l) => [...l, { name: "", star: false }])}>
              + Ajouter une personne
            </button>
          </div>

          {error && <p className="error">{error}</p>}
          <div className="nav-buttons">
            <button type="button" className="ghost" onClick={() => setStep(2)}>
              ← Retour
            </button>
            <button type="submit" disabled={busy}>
              {busy ? "Création…" : "Créer et obtenir le lien"}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
