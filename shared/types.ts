// Socket.IO-Protokoll und Raum-Typen (Client + Server)

import type { ActionId } from './engine/cards';
import type { Commit, Phase } from './engine/state';
import type { GameView } from './engine/views';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface LobbyPlayer {
  id: string;
  nickname: string;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
}

export interface RoomView {
  code: string;
  status: RoomStatus;
  /** Spieler-Id des Empfängers dieser View */
  selfId: string;
  players: LobbyPlayer[];
  game: GameView | null;
  /** Server-Deadline (ms epoch) der laufenden Phase, null = kein Timer */
  phaseEndsAt: number | null;
}

export interface GameEndResult {
  placements: { playerId: string; nickname: string; applaus: number; scenesWon: number }[];
  winnerIds: string[];
}

export type EmoteId = 'applaus' | 'bravo' | 'lach' | 'schock' | 'rose' | 'tomate';

export interface ClientToServerEvents {
  createRoom: (nickname: string, playerKey: string) => void;
  joinRoom: (code: string, nickname: string, playerKey: string) => void;
  rejoinRoom: (code: string, playerKey: string) => void;
  leaveRoom: () => void;
  setReady: (ready: boolean) => void;
  startGame: () => void;
  commit: (commit: Pick<Commit, 'actorId' | 'actionId' | 'secondActorId'>) => void;
  uncommit: () => void;
  mulligan: (actorId: string) => void;
  discardAction: (actionId: ActionId) => void;
  sendEmote: (emote: EmoteId) => void;
  rematch: () => void;
}

export interface ServerToClientEvents {
  roomUpdated: (room: RoomView) => void;
  gameEnded: (result: GameEndResult) => void;
  playerDisconnected: (playerId: string) => void;
  playerReconnected: (playerId: string) => void;
  emote: (playerId: string, emote: EmoteId) => void;
  error: (message: string) => void;
}

export type { GameView, Phase, Commit, ActionId };
