// Optionale Accounts: Token-Handling + API-Aufrufe

import { socket } from './socket';

export interface Stats {
  username: string;
  games: number;
  wins: number;
  avgPlacement: number | null;
  totalApplaus: number;
  totalScenes: number;
  lieblingsSchauspieler: string | null;
}

export function getToken(): string | null {
  return localStorage.getItem('rampenlicht.token');
}

export function getUsername(): string | null {
  return localStorage.getItem('rampenlicht.username');
}

function storeAuth(token: string, username: string) {
  localStorage.setItem('rampenlicht.token', token);
  localStorage.setItem('rampenlicht.username', username);
  // Socket neu verbinden, damit der Handshake das Token mitsendet
  socket.disconnect().connect();
}

async function authRequest(path: string, username: string, password: string): Promise<string | null> {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const body = (await res.json()) as { token?: string; username?: string; error?: string };
  if (!res.ok || !body.token || !body.username) return body.error ?? 'Unbekannter Fehler';
  storeAuth(body.token, body.username);
  return null;
}

export const login = (u: string, p: string) => authRequest('login', u, p);
export const register = (u: string, p: string) => authRequest('register', u, p);

export async function logout() {
  const token = getToken();
  if (token) {
    await fetch('/api/logout', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }
  localStorage.removeItem('rampenlicht.token');
  localStorage.removeItem('rampenlicht.username');
  socket.disconnect().connect();
}

export async function fetchStats(): Promise<Stats | null> {
  const token = getToken();
  if (!token) return null;
  const res = await fetch('/api/me/stats', { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  return (await res.json()) as Stats;
}
