/** Importance d'une personne pour l'événement. */
export type Importance = "indispensable" | "important" | "bonus";

/** Marquage manuel d'un jour par un participant. */
/** off = pas libre, yes = libre (même si l'agenda dit occupé), maybe = si besoin, ideal = jour préféré. */
export type DayMark = "off" | "yes" | "maybe" | "ideal";

/** Intervalle occupé, en ms UTC. On ne garde jamais le titre des rendez-vous. */
export interface BusyInterval {
  start: number;
  end: number;
}

export type SlotKind = "journee" | "midi" | "soir" | "custom";

export interface SlotSpec {
  kind: SlotKind;
  /** "HH:MM" heure locale */
  start: string;
  /** "HH:MM" heure locale, "24:00" autorisé */
  end: string;
}

export const SLOT_PRESETS: Record<Exclude<SlotKind, "custom">, SlotSpec & { label: string }> = {
  journee: { kind: "journee", start: "10:00", end: "23:00", label: "Toute la journée" },
  midi: { kind: "midi", start: "11:30", end: "15:30", label: "Le midi (déjeuner)" },
  soir: { kind: "soir", start: "18:30", end: "23:30", label: "Le soir (dîner / réveillon)" },
};

export interface EventSettings {
  title: string;
  timezone: string;
  /** Premier jour possible (inclus) */
  windowStart: string;
  /** Dernier jour possible (inclus) */
  windowEnd: string;
  slot: SlotSpec;
  /** Nombre de jours consécutifs (1 = un seul jour, 2 = un week-end…) */
  durationDays: number;
  /** Jours de semaine préférés (0 = dimanche … 6 = samedi). Vide = pas de préférence. */
  preferredWeekdays: number[];
  /** Dates "idéales" pour l'organisateur (ex. 24 et 25 décembre) */
  idealDates: string[];
  /** Dates impossibles pour l'organisateur */
  excludedDates: string[];
}

export interface ParticipantAvailability {
  id: string;
  name: string;
  importance: Importance;
  busy: BusyInterval[];
  marks: Record<string, DayMark>;
  /** false = la personne n'a encore rien renseigné (ni agenda, ni dates) */
  responded: boolean;
}

export type Status = "free" | "partial" | "busy";
export type Reason = "agenda" | "manuel" | "si-besoin";

export interface ParticipantVerdict {
  participantId: string;
  name: string;
  importance: Importance;
  status: Status;
  reason: Reason | null;
  /** La personne a marqué au moins un des jours comme "idéal" */
  ideal: boolean;
}

export interface Candidate {
  /** Premier jour */
  startDate: string;
  /** Tous les jours couverts */
  dates: string[];
  /** Score de classement (plus haut = mieux) */
  score: number;
  /** Présence pondérée par l'importance, de 0 à 1 */
  attendance: number;
  counts: { free: number; partial: number; busy: number };
  verdicts: ParticipantVerdict[];
  /** Noms des personnes indispensables absentes */
  missingIndispensable: string[];
  /** Petits plus affichés (ex. "Date idéale", "Week-end") */
  perks: string[];
}

export interface SplitPlan {
  first: Candidate;
  second: Candidate;
  /** Noms présents uniquement à la première date */
  onlyFirst: string[];
  onlySecond: string[];
  both: string[];
  /** Personne n'est disponible à aucune des deux dates */
  missing: string[];
}

export interface UnlockHint {
  candidate: Candidate;
  blockerId: string;
  blockerName: string;
}

export interface PlanB {
  /** Faire l'événement en deux fois pour voir tout le monde */
  split: SplitPlan | null;
  /** "Si X se libère ce jour-là, tout le monde est là" */
  unlocks: UnlockHint[];
  /** La date qui réunit le plus de monde (en nombre de têtes) si différente de la meilleure */
  mostPeople: Candidate | null;
  /** La meilleure date où tous les indispensables sont là, si la meilleure en rate un */
  allIndispensables: Candidate | null;
  /** Conseil d'élargir la période */
  widenWindow: boolean;
}

export interface ScheduleResult {
  /** Tous les créneaux évalués, triés du meilleur au moins bon */
  ranked: Candidate[];
  best: Candidate | null;
  alternatives: Candidate[];
  /** Nombre de dates où absolument tout le monde est libre */
  perfectCount: number;
  planB: PlanB | null;
  /** Participants qui n'ont pas encore répondu (ignorés dans le calcul) */
  pending: { id: string; name: string }[];
  headline: string;
}
