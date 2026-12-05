"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { MonthCalendar } from "@/components/MonthCalendar";
import { adminTokenKey, api, writeLocal } from "@/lib/client";
import { addDays, daysBetween, formatDayLong, formatWindow, todayIn } from "@/lib/dates";
import type { SlotKind } from "@/lib/scheduler/types";

type PresetId = "noel" | "nouvelan" | "repas" | "anniv" | "weekend" | "autre";

interface Preset {
  id: PresetId;
  label: string;
  hint: string;
  icon: string;
  color: string;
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
    icon: "tree",
    color: "green",
    hint: "24, 25 décembre…",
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
    icon: "sparkle",
    color: "blue",
    hint: "le 31 au soir",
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
    icon: "fork",
    color: "yellow",
    hint: "un midi, le week-end",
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
    icon: "cake",
    color: "pink",
    hint: "un soir",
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
    icon: "home",
    color: "blue",
    hint: "deux jours",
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
    icon: "plus",
    color: "",
    hint: "à vous de dire",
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
    <form onSubmit={submit}>
      <ol className="stepper" aria-label={`Étape ${step} sur 3`}>
        {STEP_LABELS.map((label, i) => {
          const n = i + 1;
          return (
            <li key={label} className={n < step ? "done" : n === step ? "on" : ""} aria-current={n === step ? "step" : undefined}>
              {label}
            </li>
          );
        })}
      </ol>

      {step === 1 && (
        <section>
          <h1 style={{ marginBottom: 16 }}>Qu&apos;est-ce qu&apos;on organise&nbsp;?</h1>
          <div className="option-list">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" className="option-row" onClick={() => choosePreset(p.id)}>
                <span className={`tile-icon ${p.color}`} aria-hidden>
                  <Icon name={p.icon} size={26} />
                </span>
                <span className="option-text">
                  <span>{p.label}</span>
                  <span className="hint">{p.hint}</span>
                </span>
                <Icon name="chevron" size={18} />
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="stack" style={{ gap: 16 }}>
          <h1>Entre quelles dates&nbsp;?</h1>
          <div className="grid2" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
            <label className="field">
              Du
              <input type="date" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} required />
            </label>
            <label className="field">
              Au
              <input type="date" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} required />
            </label>
          </div>
          {validWindow ? (
            <div>
              <p className="muted small" style={{ marginBottom: 10 }}>
                Touchez un jour pour le marquer comme idéal (point rouge). C&apos;est facultatif.
              </p>
              <MonthCalendar
                start={windowStart}
                end={windowEnd}
                day={(d) => ({ dot: ideal.includes(d) })}
                onPick={(d) => setIdeal((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d]))}
                pickLabel={(d, st) => `${formatDayLong(d)}${st.dot ? ", jour idéal" : ""}`}
              />
              <p className="summary" style={{ marginTop: 14 }}>
                {current.label} : {formatWindow(windowStart, windowEnd)}
                {ideal.length > 0 && <>, si possible le {[...ideal].sort().map((d) => formatDayLong(d)).join(" ou le ")}</>}.
              </p>
            </div>
          ) : (
            <p className="error">La date de fin doit être après la date de début (3 mois au maximum).</p>
          )}

          <details className="more">
            <summary>Moment de la journée, durée</summary>
            <div className="grid2" style={{ marginTop: 8 }}>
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
          </details>

          <div className="nav-buttons">
            <button type="button" className="secondary" onClick={() => setStep(1)} aria-label="Retour">
              <Icon name="back" />
            </button>
            <button type="button" disabled={!validWindow} onClick={() => setStep(3)}>
              Continuer
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="stack" style={{ gap: 16 }}>
          <h1>Qui est invité&nbsp;?</h1>
          <label className="field">
            Votre prénom
            <input type="text" value={organizerName} onChange={(e) => setOrganizerName(e.target.value)} maxLength={40} placeholder="Ex. Sam" autoFocus />
          </label>
          <label className="field">
            Le nom de l&apos;événement
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Ex. Noël chez Mamie" />
          </label>

          <div className="stack" style={{ gap: 8 }}>
            <span className="field" style={{ display: "block" }}>
              Les invités, une personne ou un couple par ligne
            </span>
            {invitees.map((inv, i) => (
              <div key={i} className="invitee">
                <input
                  type="text"
                  aria-label={`Invité ${i + 1}`}
                  placeholder={["Ex. Mamie et Papi", "Ex. Tonton Marc", "Ex. Léa et Hugo"][i] ?? "Prénom"}
                  value={inv.name}
                  maxLength={40}
                  onChange={(e) => setInvitees((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                />
                <button
                  type="button"
                  className={`star ${inv.star ? "on" : ""}`}
                  aria-pressed={inv.star}
                  aria-label="Doit absolument venir"
                  title="Doit absolument venir"
                  onClick={() => setInvitees((l) => l.map((x, j) => (j === i ? { ...x, star: !x.star } : x)))}
                >
                  <Icon name="star" />
                </button>
              </div>
            ))}
            <p className="hint" style={{ margin: 0 }}>
              L&apos;étoile rouge : on ne fait pas sans cette personne. Chacun peut aussi s&apos;ajouter avec le lien.
            </p>
            <button type="button" className="secondary" onClick={() => setInvitees((l) => [...l, { name: "", star: false }])}>
              <Icon name="plus" />
              Ajouter une personne
            </button>
          </div>

          {error && <p className="error">{error}</p>}
          <div className="nav-buttons">
            <button type="button" className="secondary" onClick={() => setStep(2)} aria-label="Retour">
              <Icon name="back" />
            </button>
            <button type="submit" disabled={busy}>
              {busy ? "Création…" : "Créer et obtenir le lien"}
            </button>
          </div>
        </section>
      )}
    </form>
  );
}
