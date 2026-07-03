// Raum-Lifecycle + serverseitiger Spielablauf (Timer, Auto-Commit, Autopilot).
// Die Spiellogik selbst lebt im shared/engine-Reducer; hier nur Orchestrierung.

import crypto from 'crypto';
import type { ActionId, CardsData } from '../../../shared/engine/cards';
import {
  AKT_END_SECONDS,
  COMMIT_SECONDS,
  DISCONNECT_GRACE_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  REVEAL_SECONDS,
} from '../../../shared/engine/constants';
import { allCommitted, applyAction, validateAction, type GameAction } from '../../../shared/engine/engine';
import { setupGame, type Commit, type GameState } from '../../../shared/engine/state';
import { redactStateFor } from '../../../shared/engine/views';
import { FINALE, SCENE_POOL } from '../../../shared/data/scenes';
import type { GameEndResult, RoomView } from '../../../shared/types';

export interface RoomPlayer {
  playerId: string;
  playerKey: string;
  nickname: string;
  socketId: string | null;
  ready: boolean;
  connected: boolean;
  autopilot: boolean;
  userId: number | null;
}

export interface Room {
  code: string;
  status: 'lobby' | 'playing' | 'finished';
  players: RoomPlayer[];
  hostPlayerId: string;
  game: GameState | null;
  phaseEndsAt: number | null;
  timer: NodeJS.Timeout | null;
  graceTimers: Map<string, NodeJS.Timeout>;
  lastActivity: number;
  lastResult: GameEndResult | null;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I/O/0/1

export interface RoomEvents {
  onRoomUpdated: (room: Room) => void;
  onGameEnded: (room: Room, result: GameEndResult) => void;
}

export interface Timings {
  commit: number;
  reveal: number;
  aktEnd: number;
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private keyIndex = new Map<string, string>(); // playerKey -> roomCode
  private cards: CardsData;
  private events: RoomEvents;
  private timings: Timings;

  constructor(cards: CardsData, events: RoomEvents, timings?: Partial<Timings>) {
    this.cards = cards;
    this.events = events;
    this.timings = {
      commit: timings?.commit ?? COMMIT_SECONDS,
      reveal: timings?.reveal ?? REVEAL_SECONDS,
      aktEnd: timings?.aktEnd ?? AKT_END_SECONDS,
    };
    setInterval(() => this.cleanupInactiveRooms(), 5 * 60 * 1000).unref();
  }

  // ---------- Lobby ----------

  hasRoom(code: string) {
    return this.rooms.has(code);
  }

  getRoom(code: string) {
    return this.rooms.get(code) ?? null;
  }

  getRoomByPlayerKey(playerKey: string): Room | null {
    const code = this.keyIndex.get(playerKey);
    return code ? (this.rooms.get(code) ?? null) : null;
  }

  private generateCode(): string {
    let code: string;
    do {
      const bytes = crypto.randomBytes(5);
      code = Array.from(bytes, (b) => ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length]).join('');
    } while (this.rooms.has(code));
    return code;
  }

  createRoom(nickname: string, playerKey: string, socketId: string, userId: number | null): Room {
    this.leaveRoom(playerKey);
    const playerId = crypto.randomUUID();
    const room: Room = {
      code: this.generateCode(),
      status: 'lobby',
      players: [
        { playerId, playerKey, nickname, socketId, ready: false, connected: true, autopilot: false, userId },
      ],
      hostPlayerId: playerId,
      game: null,
      phaseEndsAt: null,
      timer: null,
      graceTimers: new Map(),
      lastActivity: Date.now(),
      lastResult: null,
    };
    this.rooms.set(room.code, room);
    this.keyIndex.set(playerKey, room.code);
    return room;
  }

  joinRoom(code: string, nickname: string, playerKey: string, socketId: string, userId: number | null): Room | string {
    const room = this.rooms.get(code);
    if (!room) return 'Raum nicht gefunden';
    if (room.status !== 'lobby') return 'Das Spiel läuft bereits';
    if (room.players.length >= MAX_PLAYERS) return 'Der Raum ist voll';
    this.leaveRoom(playerKey);
    room.players.push({
      playerId: crypto.randomUUID(),
      playerKey,
      nickname,
      socketId,
      ready: false,
      connected: true,
      autopilot: false,
      userId,
    });
    this.keyIndex.set(playerKey, code);
    room.lastActivity = Date.now();
    return room;
  }

  /** Reconnect: neuer Socket übernimmt den bestehenden Sitz */
  rejoinRoom(code: string, playerKey: string, socketId: string): Room | string {
    const room = this.rooms.get(code);
    if (!room) return 'Raum nicht gefunden';
    const player = room.players.find((p) => p.playerKey === playerKey);
    if (!player) return 'Kein Sitz in diesem Raum';
    player.socketId = socketId;
    player.connected = true;
    player.autopilot = false;
    const grace = room.graceTimers.get(player.playerId);
    if (grace) {
      clearTimeout(grace);
      room.graceTimers.delete(player.playerId);
    }
    room.lastActivity = Date.now();
    return room;
  }

  leaveRoom(playerKey: string): Room | null {
    const room = this.getRoomByPlayerKey(playerKey);
    if (!room) return null;
    this.keyIndex.delete(playerKey);
    const player = room.players.find((p) => p.playerKey === playerKey);
    if (!player) return room;

    if (room.status === 'playing' && room.game) {
      // Sitz bleibt bestehen (das Spiel darf nicht stocken) – dauerhafter Autopilot
      player.socketId = null;
      player.connected = false;
      player.autopilot = true;
      if (room.players.every((p) => p.autopilot)) {
        this.destroyRoom(room);
        return null;
      }
      this.runAutopilotFor(room, player.playerId);
      room.lastActivity = Date.now();
      return room;
    }

    room.players.splice(room.players.indexOf(player), 1);
    if (room.players.length === 0) {
      this.destroyRoom(room);
      return null;
    }
    if (room.hostPlayerId === player.playerId) {
      room.hostPlayerId = room.players[0].playerId;
    }
    room.lastActivity = Date.now();
    return room;
  }

  handleDisconnect(socketId: string): Room | null {
    for (const room of this.rooms.values()) {
      const player = room.players.find((p) => p.socketId === socketId);
      if (!player) continue;
      player.socketId = null;
      player.connected = false;

      if (room.status === 'lobby') {
        // In der Lobby fliegt man raus
        return this.leaveRoom(player.playerKey) ?? null;
      }
      // Im Spiel: 3 Minuten Gnadenfrist, dann Autopilot
      const timer = setTimeout(() => {
        room.graceTimers.delete(player.playerId);
        if (!player.connected) {
          player.autopilot = true;
          this.runAutopilotFor(room, player.playerId);
          this.events.onRoomUpdated(room);
        }
      }, DISCONNECT_GRACE_MS);
      timer.unref();
      room.graceTimers.set(player.playerId, timer);
      return room;
    }
    return null;
  }

  setReady(playerKey: string, ready: boolean): Room | null {
    const room = this.getRoomByPlayerKey(playerKey);
    if (!room || room.status !== 'lobby') return null;
    const player = room.players.find((p) => p.playerKey === playerKey);
    if (!player) return null;
    player.ready = ready;
    room.lastActivity = Date.now();
    return room;
  }

  // ---------- Spielablauf ----------

  startGame(playerKey: string): Room | string {
    const room = this.getRoomByPlayerKey(playerKey);
    if (!room) return 'Kein Raum';
    const player = room.players.find((p) => p.playerKey === playerKey);
    if (!player || player.playerId !== room.hostPlayerId) return 'Nur der Host kann starten';
    if (room.status === 'playing') return 'Das Spiel läuft bereits';
    if (room.players.length < MIN_PLAYERS) return `Mindestens ${MIN_PLAYERS} Spieler nötig`;
    const notReady = room.players.filter((p) => p.playerId !== room.hostPlayerId && !p.ready);
    if (notReady.length > 0) return 'Nicht alle Spieler sind bereit';

    const seed = crypto.randomInt(0, 2 ** 31);
    room.game = setupGame(
      room.players.map((p) => ({ id: p.playerId, nickname: p.nickname })),
      seed,
      this.cards,
      SCENE_POOL,
      FINALE
    );
    room.status = 'playing';
    room.lastResult = null;
    this.enterPhase(room);
    return room;
  }

  /** Spieler-Action aus dem Socket-Handler (bereits format-validiert) */
  playerAction(playerKey: string, action: GameAction): Room | string {
    const room = this.getRoomByPlayerKey(playerKey);
    if (!room || room.status !== 'playing' || !room.game) return 'Kein laufendes Spiel';
    const player = room.players.find((p) => p.playerKey === playerKey);
    if (!player) return 'Unbekannter Spieler';
    if ('playerId' in action && action.playerId !== player.playerId) return 'Ungültige Spieler-Id';

    const error = validateAction(room.game, action, this.cards);
    if (error) return error;
    room.game = applyAction(room.game, action, this.cards);
    room.lastActivity = Date.now();

    if (room.game.phase === 'commit' && allCommitted(room.game)) {
      this.doResolve(room);
    }
    return room;
  }

  rematch(playerKey: string): Room | string {
    const room = this.getRoomByPlayerKey(playerKey);
    if (!room) return 'Kein Raum';
    if (room.status !== 'finished') return 'Das Spiel läuft noch';
    // Verwaiste Sitze (Rage-Quit/Timeout) aus der neuen Lobby entfernen
    for (const p of room.players.filter((x) => !x.connected)) this.keyIndex.delete(p.playerKey);
    room.players = room.players.filter((p) => p.connected);
    if (room.players.length === 0) {
      this.destroyRoom(room);
      return 'Raum ist leer';
    }
    if (!room.players.some((p) => p.playerId === room.hostPlayerId)) {
      room.hostPlayerId = room.players[0].playerId;
    }
    room.status = 'lobby';
    room.game = null;
    room.phaseEndsAt = null;
    for (const p of room.players) p.ready = false;
    room.lastActivity = Date.now();
    return room;
  }

  private clearTimer(room: Room) {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    room.phaseEndsAt = null;
  }

  private setTimer(room: Room, seconds: number, fn: () => void) {
    this.clearTimer(room);
    room.phaseEndsAt = Date.now() + seconds * 1000;
    room.timer = setTimeout(fn, seconds * 1000);
  }

  /** Nach jedem Phasenwechsel: Timer stellen + Autopiloten committen lassen */
  private enterPhase(room: Room) {
    const game = room.game!;
    switch (game.phase) {
      case 'commit': {
        this.setTimer(room, this.timings.commit, () => this.onCommitTimeout(room));
        for (const p of room.players) {
          if (p.autopilot) this.runAutopilotFor(room, p.playerId);
        }
        break;
      }
      case 'reveal': {
        this.setTimer(room, this.timings.reveal, () => this.doAdvance(room));
        break;
      }
      case 'aktEnd': {
        this.setTimer(room, this.timings.aktEnd, () => this.doAdvance(room));
        break;
      }
      case 'gameEnd': {
        this.clearTimer(room);
        room.status = 'finished';
        const result: GameEndResult = {
          placements: [...game.players]
            .sort((a, b) => b.applaus - a.applaus || b.scenesWon - a.scenesWon)
            .map((p) => ({
              playerId: p.id,
              nickname: p.nickname,
              applaus: p.applaus,
              scenesWon: p.scenesWon,
            })),
          winnerIds: game.winnerIds ?? [],
        };
        room.lastResult = result;
        this.events.onGameEnded(room, result);
        break;
      }
    }
    this.events.onRoomUpdated(room);
  }

  private runAutopilotFor(room: Room, playerId: string) {
    const game = room.game;
    if (!game || game.phase !== 'commit') return;
    const seat = game.players.find((p) => p.id === playerId);
    if (!seat || seat.commit) return;
    if (validateAction(game, { type: 'autoCommit', playerId }, this.cards) === null) {
      room.game = applyAction(game, { type: 'autoCommit', playerId }, this.cards);
      if (allCommitted(room.game)) this.doResolve(room);
    }
  }

  private onCommitTimeout(room: Room) {
    const game = room.game;
    if (!game || game.phase !== 'commit') return;
    let g = game;
    for (const p of g.players) {
      if (!p.commit) g = applyAction(g, { type: 'autoCommit', playerId: p.id }, this.cards);
    }
    room.game = g;
    this.doResolve(room);
  }

  private doResolve(room: Room) {
    if (!room.game || room.game.phase !== 'commit' || !allCommitted(room.game)) return;
    room.game = applyAction(room.game, { type: 'resolve' }, this.cards);
    this.enterPhase(room);
  }

  private doAdvance(room: Room) {
    if (!room.game || (room.game.phase !== 'reveal' && room.game.phase !== 'aktEnd')) return;
    room.game = applyAction(room.game, { type: 'advance' }, this.cards);
    this.enterPhase(room);
  }

  // ---------- Views ----------

  viewFor(room: Room, playerId: string): RoomView {
    return {
      code: room.code,
      status: room.status,
      selfId: playerId,
      players: room.players.map((p) => ({
        id: p.playerId,
        nickname: p.nickname,
        ready: p.ready,
        isHost: p.playerId === room.hostPlayerId,
        connected: p.connected,
      })),
      game: room.game ? redactStateFor(room.game, playerId) : null,
      phaseEndsAt: room.phaseEndsAt,
    };
  }

  // ---------- Cleanup ----------

  private destroyRoom(room: Room) {
    this.clearTimer(room);
    for (const t of room.graceTimers.values()) clearTimeout(t);
    for (const p of room.players) this.keyIndex.delete(p.playerKey);
    this.rooms.delete(room.code);
  }

  private cleanupInactiveRooms() {
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const room of this.rooms.values()) {
      const anyConnected = room.players.some((p) => p.connected);
      if (!anyConnected && room.lastActivity < cutoff) this.destroyRoom(room);
    }
  }
}
