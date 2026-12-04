import type {
  BusyInterval,
  DayMark,
  EventSettings,
  Importance,
  Reason,
  ScheduleResult,
  Status,
} from "../scheduler/types";

export type SourceKind = "google" | "lien" | "fichier";

export interface CalendarSource {
  id: string;
  kind: SourceKind;
  /** ex. "Google Agenda", "icloud.com", "agenda.ics" */
  label: string;
  syncedAt: string;
  busy: BusyInterval[];
}

export interface StoredEvent {
  id: string;
  adminToken: string;
  createdAt: string;
  organizerName: string;
  description: string;
  settings: EventSettings;
  chosenStartDate: string | null;
}

export interface StoredParticipant {
  id: string;
  editToken: string;
  name: string;
  importance: Importance;
  marks: Record<string, DayMark>;
  sources: CalendarSource[];
  /** La personne (ou l'organisateur pour elle) a renseigné quelque chose */
  responded: boolean;
  addedBy: "self" | "organizer";
  createdAt: string;
  updatedAt: string;
}

/** Ce qui est envoyé aux navigateurs : jamais de jeton, jamais d'horaires précis. */
export interface PublicParticipant {
  id: string;
  name: string;
  importance: Importance;
  responded: boolean;
  addedBy: "self" | "organizer";
  sources: { id: string; kind: SourceKind; label: string; syncedAt: string }[];
  marks: Record<string, DayMark>;
  days: Record<string, { status: Status; reason: Reason | null }>;
}

export interface PublicEvent {
  id: string;
  organizerName: string;
  description: string;
  settings: EventSettings;
  chosenStartDate: string | null;
  createdAt: string;
}

export interface EventView {
  event: PublicEvent;
  participants: PublicParticipant[];
  result: ScheduleResult;
  isAdmin: boolean;
  googleEnabled: boolean;
}
