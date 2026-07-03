// Redigierte Spieler-Sichten: fremde Hände, Commits und Stapel bleiben verborgen.

import type { ActionId, SceneCard } from './cards';
import type { Commit, GameState, Phase, SceneResolution } from './state';

export interface OpponentView {
  id: string;
  nickname: string;
  seat: number;
  handCount: number;
  garderobe: string[]; // öffentlich sichtbar (bereits gespielt)
  actionHandCount: number;
  applaus: number;
  scenesWon: number;
  committed: boolean;
}

export interface SelfView extends OpponentView {
  hand: string[];
  actionHand: ActionId[];
  commit: Commit | null;
  mulliganUsed: boolean;
  usedActorIds: string[];
}

export interface GameView {
  phase: Phase;
  sceneIndex: number;
  scene: SceneCard;
  startSeat: number;
  self: SelfView;
  opponents: OpponentView[];
  actionDeckCount: number;
  lastResolution: SceneResolution | null;
  winnerIds: string[] | null;
}

export function redactStateFor(state: GameState, playerId: string): GameView {
  const self = state.players.find((p) => p.id === playerId);
  if (!self) throw new Error(`Spieler ${playerId} nicht im Spiel`);

  const opponentView = (p: (typeof state.players)[number]): OpponentView => ({
    id: p.id,
    nickname: p.nickname,
    seat: p.seat,
    handCount: p.hand.length,
    garderobe: p.garderobe,
    actionHandCount: p.actionHand.length,
    applaus: p.applaus,
    scenesWon: p.scenesWon,
    committed: p.commit !== null,
  });

  return {
    phase: state.phase,
    sceneIndex: state.sceneIndex,
    scene: state.scenes[state.sceneIndex],
    startSeat: state.startSeat,
    self: {
      ...opponentView(self),
      hand: self.hand,
      actionHand: self.actionHand,
      commit: self.commit,
      mulliganUsed: self.mulliganUsed,
      usedActorIds: self.usedActorIds,
    },
    opponents: state.players.filter((p) => p.id !== playerId).map(opponentView),
    actionDeckCount: state.actionDeck.length,
    lastResolution: state.lastResolution,
    winnerIds: state.winnerIds,
  };
}
