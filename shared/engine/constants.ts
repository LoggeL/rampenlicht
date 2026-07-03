// Zentrale Balance- und Ablauf-Konstanten (Feintuning nach Testrunden hier)

export const NUM_SCENES = 9;
export const ACT_SIZE = 3; // Szenen pro Akt
export const RANDOM_SCENES = 8; // + fixes Finale

export const HAND_COMPOSITION = { star: 2, stamm: 2, newcomer: 1 } as const;
export const ACTION_COPIES = 3; // Kopien je Aktionskartentyp im Deck
export const START_ACTION_CARDS = 3;
export const ACT_END_DRAW = 2;
export const ACT_END_DRAW_LAST = 3; // "Sonderprobe" für Letztplatzierte
export const ACTION_HAND_LIMIT = 6;

/** Applaus nach Platzierung, indexiert per Spielerzahl */
export const APPLAUS_TABLE: Record<number, number[]> = {
  2: [3, 1],
  3: [4, 2, 1],
  4: [5, 3, 1, 0],
};

/** Akt 3 zählt doppelt */
export const FINAL_ACT_MULTIPLIER = 2;

// Timer (Server)
export const COMMIT_SECONDS = 60;
export const REVEAL_SECONDS = 9;
export const AKT_END_SECONDS = 25;
export const DISCONNECT_GRACE_MS = 3 * 60 * 1000;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const NICKNAME_MAX = 20;
