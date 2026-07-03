// Socket.IO-Handler: Input-Validierung an der Grenze, dann RoomManager.

import type { Server, Socket } from 'socket.io';
import type { ActionId } from '../../../shared/engine/cards';
import { NICKNAME_MAX } from '../../../shared/engine/constants';
import type { ClientToServerEvents, EmoteId, ServerToClientEvents } from '../../../shared/types';
import type { Room, RoomManager } from '../rooms/roomManager';

type IO = Server<ClientToServerEvents, ServerToClientEvents>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const EMOTES: EmoteId[] = ['applaus', 'bravo', 'lach', 'schock', 'rose', 'tomate'];
const ACTION_IDS = new Set([
  'souffleuse', 'regieanweisung', 'lichtausfall', 'tontechnik', 'pyrotechnik', 'technikprobe',
  'kostuemwechsel', 'textblackout', 'zweiteBesetzung', 'probenpause', 'claqueure', 'websiteHype',
]);

function sanitizeNickname(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, NICKNAME_MAX);
}

function isPlayerKey(key: unknown): key is string {
  return typeof key === 'string' && key.length >= 8 && key.length <= 64;
}

export function broadcastRoom(io: IO, manager: RoomManager, room: Room) {
  for (const p of room.players) {
    if (p.socketId) io.to(p.socketId).emit('roomUpdated', manager.viewFor(room, p.playerId));
  }
}

export function registerHandlers(io: IO, manager: RoomManager) {
  io.on('connection', (socket: GameSocket) => {
    // playerKey des Sockets (nach create/join/rejoin gesetzt)
    let playerKey: string | null = null;
    const userId: number | null = (socket.data as { userId?: number }).userId ?? null;

    const fail = (message: string) => socket.emit('error', message);

    const withRoom = (result: Room | string | null) => {
      if (result === null) return;
      if (typeof result === 'string') return fail(result);
      broadcastRoom(io, manager, result);
    };

    socket.on('createRoom', (nickname, key) => {
      const name = sanitizeNickname(nickname);
      if (!name || !isPlayerKey(key)) return fail('Ungültiger Name');
      playerKey = key;
      withRoom(manager.createRoom(name, key, socket.id, userId));
    });

    socket.on('joinRoom', (code, nickname, key) => {
      const name = sanitizeNickname(nickname);
      if (!name || !isPlayerKey(key) || typeof code !== 'string') return fail('Ungültige Eingabe');
      playerKey = key;
      withRoom(manager.joinRoom(code.trim().toUpperCase(), name, key, socket.id, userId));
    });

    socket.on('rejoinRoom', (code, key) => {
      if (!isPlayerKey(key) || typeof code !== 'string') return fail('Ungültige Eingabe');
      const result = manager.rejoinRoom(code.trim().toUpperCase(), key, socket.id);
      if (typeof result === 'string') return fail(result);
      playerKey = key;
      const player = result.players.find((p) => p.playerKey === key);
      if (player) {
        for (const p of result.players) {
          if (p.socketId && p.playerId !== player.playerId)
            io.to(p.socketId).emit('playerReconnected', player.playerId);
        }
      }
      broadcastRoom(io, manager, result);
    });

    socket.on('leaveRoom', () => {
      if (!playerKey) return;
      const room = manager.leaveRoom(playerKey);
      playerKey = null;
      if (room) broadcastRoom(io, manager, room);
    });

    socket.on('setReady', (ready) => {
      if (!playerKey || typeof ready !== 'boolean') return;
      const room = manager.setReady(playerKey, ready);
      if (room) broadcastRoom(io, manager, room);
    });

    socket.on('startGame', () => {
      if (!playerKey) return;
      withRoom(manager.startGame(playerKey));
    });

    socket.on('commit', (commit) => {
      if (!playerKey || typeof commit !== 'object' || commit === null) return;
      const { actorId, actionId, secondActorId } = commit as Record<string, unknown>;
      if (typeof actorId !== 'string') return fail('Ungültiges Commit');
      if (actionId !== undefined && (typeof actionId !== 'string' || !ACTION_IDS.has(actionId)))
        return fail('Ungültige Aktionskarte');
      if (secondActorId !== undefined && typeof secondActorId !== 'string')
        return fail('Ungültiges Commit');

      const room = manager.getRoomByPlayerKey(playerKey);
      const player = room?.players.find((p) => p.playerKey === playerKey);
      if (!room || !player) return fail('Kein Raum');
      withRoom(
        manager.playerAction(playerKey, {
          type: 'commit',
          playerId: player.playerId,
          commit: {
            actorId,
            ...(actionId !== undefined ? { actionId: actionId as ActionId } : {}),
            ...(secondActorId !== undefined ? { secondActorId } : {}),
          },
        })
      );
    });

    socket.on('uncommit', () => {
      if (!playerKey) return;
      const room = manager.getRoomByPlayerKey(playerKey);
      const player = room?.players.find((p) => p.playerKey === playerKey);
      if (!room || !player) return;
      withRoom(manager.playerAction(playerKey, { type: 'uncommit', playerId: player.playerId }));
    });

    socket.on('mulligan', (actorId) => {
      if (!playerKey || typeof actorId !== 'string') return;
      const room = manager.getRoomByPlayerKey(playerKey);
      const player = room?.players.find((p) => p.playerKey === playerKey);
      if (!room || !player) return;
      withRoom(manager.playerAction(playerKey, { type: 'mulligan', playerId: player.playerId, actorId }));
    });

    socket.on('discardAction', (actionId) => {
      if (!playerKey || typeof actionId !== 'string' || !ACTION_IDS.has(actionId)) return;
      const room = manager.getRoomByPlayerKey(playerKey);
      const player = room?.players.find((p) => p.playerKey === playerKey);
      if (!room || !player) return;
      withRoom(
        manager.playerAction(playerKey, {
          type: 'discardAction',
          playerId: player.playerId,
          actionId: actionId as ActionId,
        })
      );
    });

    socket.on('sendEmote', (emote) => {
      if (!playerKey || !EMOTES.includes(emote)) return;
      const room = manager.getRoomByPlayerKey(playerKey);
      const player = room?.players.find((p) => p.playerKey === playerKey);
      if (!room || !player) return;
      for (const p of room.players) {
        if (p.socketId) io.to(p.socketId).emit('emote', player.playerId, emote);
      }
    });

    socket.on('rematch', () => {
      if (!playerKey) return;
      withRoom(manager.rematch(playerKey));
    });

    socket.on('disconnect', () => {
      const room = manager.handleDisconnect(socket.id);
      if (room) {
        const player = room.players.find((p) => !p.connected && p.socketId === null);
        if (player) {
          for (const p of room.players) {
            if (p.socketId) io.to(p.socketId).emit('playerDisconnected', player.playerId);
          }
        }
        broadcastRoom(io, manager, room);
      }
    });
  });
}
