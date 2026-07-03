// Optionale Accounts: Registrierung/Login mit Session-Token, Stats-Endpoint.
// Gäste spielen ohne all das – Accounts sind nur für Statistiken.

import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import { db } from '../config/database';

export const authRouter = Router();

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,20}$/;

export function userIdForToken(token: unknown): number | null {
  if (typeof token !== 'string' || token.length < 32) return null;
  const row = db.prepare('SELECT userId FROM sessions WHERE token = ?').get(token) as
    | { userId: number }
    | undefined;
  return row?.userId ?? null;
}

function bearerToken(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return null;
  return h.slice(7);
}

function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, userId) VALUES (?, ?)').run(token, userId);
  return token;
}

authRouter.post('/register', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || !USERNAME_RE.test(username)) {
    res.status(400).json({ error: 'Benutzername: 3-20 Zeichen (Buchstaben, Zahlen, _.-)' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Passwort: mindestens 6 Zeichen' });
    return;
  }
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) {
    res.status(409).json({ error: 'Benutzername ist bereits vergeben' });
    return;
  }
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (username, passwordHash) VALUES (?, ?)').run(username, hash);
  const token = createSession(Number(info.lastInsertRowid));
  res.json({ token, username });
});

authRouter.post('/login', (req, res) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Ungültige Eingabe' });
    return;
  }
  const user = db.prepare('SELECT id, username, passwordHash FROM users WHERE username = ?').get(username) as
    | { id: number; username: string; passwordHash: string }
    | undefined;
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    res.status(401).json({ error: 'Benutzername oder Passwort falsch' });
    return;
  }
  const token = createSession(user.id);
  res.json({ token, username: user.username });
});

authRouter.post('/logout', (req, res) => {
  const token = bearerToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  res.json({ ok: true });
});

authRouter.get('/me/stats', (req, res) => {
  const userId = userIdForToken(bearerToken(req));
  if (!userId) {
    res.status(401).json({ error: 'Nicht angemeldet' });
    return;
  }
  const user = db.prepare('SELECT username FROM users WHERE id = ?').get(userId) as
    | { username: string }
    | undefined;
  const agg = db
    .prepare(
      `SELECT COUNT(*) AS games,
              SUM(CASE WHEN placement = 1 THEN 1 ELSE 0 END) AS wins,
              AVG(placement) AS avgPlacement,
              SUM(applaus) AS totalApplaus,
              SUM(szenenGewonnen) AS totalScenes
       FROM match_results WHERE userId = ?`
    )
    .get(userId) as {
    games: number;
    wins: number | null;
    avgPlacement: number | null;
    totalApplaus: number | null;
    totalScenes: number | null;
  };
  const fav = db
    .prepare(
      `SELECT lieblingsSchauspieler AS actor, COUNT(*) AS n FROM match_results
       WHERE userId = ? AND lieblingsSchauspieler IS NOT NULL
       GROUP BY lieblingsSchauspieler ORDER BY n DESC LIMIT 1`
    )
    .get(userId) as { actor: string } | undefined;

  res.json({
    username: user?.username,
    games: agg.games,
    wins: agg.wins ?? 0,
    avgPlacement: agg.avgPlacement !== null ? Math.round(agg.avgPlacement * 100) / 100 : null,
    totalApplaus: agg.totalApplaus ?? 0,
    totalScenes: agg.totalScenes ?? 0,
    lieblingsSchauspieler: fav?.actor ?? null,
  });
});

export function saveMatchResult(row: {
  userId: number;
  roomCode: string;
  playerCount: number;
  placement: number;
  applaus: number;
  szenenGewonnen: number;
  lieblingsSchauspieler: string | null;
}) {
  db.prepare(
    `INSERT INTO match_results (userId, roomCode, playerCount, placement, applaus, szenenGewonnen, lieblingsSchauspieler)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    row.userId,
    row.roomCode,
    row.playerCount,
    row.placement,
    row.applaus,
    row.szenenGewonnen,
    row.lieblingsSchauspieler
  );
}
