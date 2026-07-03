import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/types';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const socket: GameSocket = io({
  transports: ['websocket'],
  autoConnect: true,
  auth: (cb) => cb({ token: localStorage.getItem('rampenlicht.token') }),
});

export function getPlayerKey(): string {
  let key = localStorage.getItem('rampenlicht.playerKey');
  if (!key) {
    key = crypto.randomUUID();
    localStorage.setItem('rampenlicht.playerKey', key);
  }
  return key;
}

export function getStoredNickname(): string {
  return localStorage.getItem('rampenlicht.nickname') ?? '';
}

export function storeNickname(name: string) {
  localStorage.setItem('rampenlicht.nickname', name);
}

export function storeRoomCode(code: string | null) {
  if (code) localStorage.setItem('rampenlicht.roomCode', code);
  else localStorage.removeItem('rampenlicht.roomCode');
}

export function getStoredRoomCode(): string | null {
  return localStorage.getItem('rampenlicht.roomCode');
}
