export interface StoredChallenge {
  id: string;
  adminToken: string;
  createdAt: string;
  formatId: string;
  creatorName: string;
  title: string;
  timezone: string;
  startDate: string;
  days: number;
  /** Tirages au sort (mode roulette), par jour */
  draws: Record<string, { entryId: string; from: string; mission: string; at: string }>;
}

export interface ChallengeEntry {
  id: string;
  from: string;
  /** Demande / surprise / mission */
  text: string;
  /** Infos visibles même quand la surprise est cachée */
  practical: string;
  preferredDay: string | null;
  /** Placement forcé par le créateur */
  assignedDay: string | null;
  done: boolean;
  createdAt: string;
}

/** Entrée telle qu'affichée : le texte peut être masqué jusqu'au jour J. */
export interface PublicEntry extends Omit<ChallengeEntry, "text"> {
  text: string | null;
  hidden: boolean;
}

export interface AgendaDay {
  day: string;
  index: number;
  entries: PublicEntry[];
  draw: StoredChallenge["draws"][string] | null;
}

export interface ChallengeView {
  challenge: Omit<StoredChallenge, "adminToken">;
  agenda: AgendaDay[];
  reserve: PublicEntry[];
  entryCount: number;
  today: string;
  isAdmin: boolean;
}
