// SQLite über das eingebaute node:sqlite (kein nativer Build nötig).
// DB-Pfad via DB_PATH (Docker-Volume), Default: server/data/rampenlicht.db

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../../data/rampenlicht.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    passwordHash TEXT NOT NULL,
    createdAt INTEGER DEFAULT (strftime('%s','now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    createdAt INTEGER DEFAULT (strftime('%s','now'))
  );

  CREATE TABLE IF NOT EXISTS match_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    roomCode TEXT NOT NULL,
    playerCount INTEGER NOT NULL,
    placement INTEGER NOT NULL,
    applaus INTEGER NOT NULL,
    szenenGewonnen INTEGER NOT NULL,
    lieblingsSchauspieler TEXT,
    playedAt INTEGER DEFAULT (strftime('%s','now'))
  );

  CREATE INDEX IF NOT EXISTS idx_results_user ON match_results(userId);
`);

console.log(`SQLite bereit: ${DB_PATH}`);
