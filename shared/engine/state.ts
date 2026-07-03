// GameState-Typen und Setup (Austeilen mit seeded RNG)

import type { ActionId, ActorCard, CardsData, Klasse, SceneCard } from './cards';
import { rngSeed, rngShuffle, type RngState } from './rng';
import {
  ACTION_COPIES,
  HAND_COMPOSITION,
  RANDOM_SCENES,
  START_ACTION_CARDS,
} from './constants';

export type Phase = 'commit' | 'reveal' | 'aktEnd' | 'gameEnd';

export interface Commit {
  actorId: string;
  actionId?: ActionId;
  secondActorId?: string; // nur mit Zweite Besetzung
  auto?: boolean; // vom Server auto-committet (Timeout/Autopilot)
}

export interface PlayerState {
  id: string;
  nickname: string;
  seat: number;
  hand: string[]; // Schauspieler-Ids
  garderobe: string[]; // in diesem Akt eingesetzt
  actionHand: ActionId[];
  applaus: number;
  scenesWon: number;
  usedActorIds: string[]; // je eingesetzt (Frisches Gesicht)
  deployedHistory: string[]; // jeder Einsatz, mit Wiederholungen (Statistik)
  commit: Commit | null;
  mulliganUsed: boolean;
}

export interface ActorResult {
  actorId: string;
  base: number;
  twistDelta: number;
  specialDelta: number;
  actionDelta: number;
  debuffDelta: number; // von Gegnern (Lichtausfall, Textblackout, Düsterwald)
  total: number;
}

export interface PlayerSceneResult {
  playerId: string;
  actionId: ActionId | null;
  actionBlocked: boolean; // technikpanne
  actors: ActorResult[];
  chosenActorId: string;
  value: number;
  placement: number; // 1-basiert
  applausGained: number; // inkl. Boni und Akt-Multiplikator
  bonuses: { source: string; amount: number }[];
}

export interface SceneResolution {
  sceneIndex: number;
  results: PlayerSceneResult[];
  winnerId: string;
  actMultiplier: number;
}

export interface GameState {
  seed: number;
  rng: RngState;
  phase: Phase;
  sceneIndex: number; // 0..8
  scenes: SceneCard[];
  players: PlayerState[];
  startSeat: number; // rotiert pro Szene (Tiebreak)
  reserve: Record<Klasse, string[]>; // nicht ausgeteilte Schauspieler (Mulligan)
  actionDeck: ActionId[];
  actionDiscard: ActionId[];
  lastResolution: SceneResolution | null;
  winnerIds: string[] | null; // gesetzt bei gameEnd
}

export function actorById(cards: CardsData, id: string): ActorCard {
  const actor = cards.actors.find((a) => a.id === id);
  if (!actor) throw new Error(`Unbekannter Schauspieler: ${id}`);
  return actor;
}

export function currentAct(sceneIndex: number): number {
  return Math.floor(sceneIndex / 3) + 1; // 1..3
}

export function setupGame(
  playerInfos: { id: string; nickname: string }[],
  seed: number,
  cards: CardsData,
  scenePool: SceneCard[],
  finale: SceneCard
): GameState {
  if (playerInfos.length < 2 || playerInfos.length > 4)
    throw new Error('2-4 Spieler erforderlich');

  let rng = rngSeed(seed);

  // Szenen: 8 zufällige + Finale
  let shuffledScenes: SceneCard[];
  [shuffledScenes, rng] = rngShuffle(scenePool, rng);
  const scenes = [...shuffledScenes.slice(0, RANDOM_SCENES), finale];

  // Schauspieler stratifiziert austeilen
  const pools: Record<Klasse, string[]> = { star: [], stamm: [], newcomer: [] };
  for (const a of cards.actors) pools[a.klasse].push(a.id);
  for (const k of Object.keys(pools) as Klasse[]) {
    [pools[k], rng] = rngShuffle(pools[k], rng);
  }

  // Aktionsdeck
  let actionDeck: ActionId[] = [];
  for (const act of cards.actions) {
    for (let i = 0; i < ACTION_COPIES; i++) actionDeck.push(act.id);
  }
  [actionDeck, rng] = rngShuffle(actionDeck, rng);

  const players: PlayerState[] = playerInfos.map((info, seat) => {
    const hand: string[] = [];
    for (const [klasse, count] of Object.entries(HAND_COMPOSITION) as [Klasse, number][]) {
      for (let i = 0; i < count; i++) {
        const id = pools[klasse].pop();
        if (!id) throw new Error(`Zu wenige ${klasse}-Karten`);
        hand.push(id);
      }
    }
    const actionHand = actionDeck.splice(0, START_ACTION_CARDS);
    return {
      id: info.id,
      nickname: info.nickname,
      seat,
      hand,
      garderobe: [],
      actionHand,
      applaus: 0,
      scenesWon: 0,
      usedActorIds: [],
      deployedHistory: [],
      commit: null,
      mulliganUsed: false,
    };
  });

  return {
    seed,
    rng,
    phase: 'commit',
    sceneIndex: 0,
    scenes,
    players,
    startSeat: 0,
    reserve: pools,
    actionDeck,
    actionDiscard: [],
    lastResolution: null,
    winnerIds: null,
  };
}
