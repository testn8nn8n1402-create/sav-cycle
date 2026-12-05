export interface StoredBoard {
  id: string;
  adminToken: string;
  createdAt: string;
  familyName: string;
  creatorName: string;
  timezone: string;
  packIds: string[];
}

export interface Completion {
  /** Identifiant du défi du catalogue, ou "idee:<id>" pour un défi proposé par la famille */
  challengeId: string;
  by: string[];
  day: string;
  at: string;
}

export interface Idea {
  id: string;
  from: string;
  to: string | null;
  text: string;
  createdAt: string;
}

export interface Member {
  name: string;
  joinedAt: string;
}

export interface BoardView {
  board: Omit<StoredBoard, "adminToken">;
  today: string;
  /** Suggestions du jour (la première est « le défi du jour »), identiques pour toute la famille */
  daily: string[];
  completions: Record<string, Completion>;
  ideas: Idea[];
  members: string[];
  streak: number;
  doneToday: boolean;
  total: number;
  leaderboard: { name: string; count: number }[];
  isAdmin: boolean;
}
