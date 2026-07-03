# 🎭 Rampenlicht

Das Online-Kartenspiel des [Kolpingtheaters Ramsen](https://kolpingtheater-ramsen.de) – ein **Ensemble-Battler** für 2–4 Spieler mit den echten Mitgliedern des Theaters als Karten.

## Das Spiel

Jeder Spieler leitet ein Ensemble aus 5 echten Theatermitgliedern. Über **3 Akte mit je 3 Szenen** (aus echten Stücken 2016–2026) schicken alle Spieler gleichzeitig und verdeckt einen Schauspieler auf die Bühne – optional mit einer Aktionskarte (Souffleuse, Lichtausfall, Pyrotechnik …).

- Jede Szene wertet eine Eigenschaft: **Bühnenpräsenz** ⭐, **Improvisation** ⚡ oder **Charisma** ❤️ – plus einen Twist (Open Air, Technikpanne, Lampenfieber …)
- Der höchste Wert gewinnt **Applaus**; eingesetzte Schauspieler ruhen bis zum Akt-Ende in der Garderobe
- **Akt 3 zählt doppelt**, das Finale wertet alle Eigenschaften – Comebacks bis zuletzt möglich
- Kartenwerte werden **deterministisch aus der echten Rollen-Historie** der Mitglieder berechnet (Hauptrollen → Präsenz, Ensemblearbeit → Improvisation, Erfahrung → Charisma)

Partie-Dauer: ~15–20 Minuten. Raum-Code teilen genügt – kein Account nötig (optional für Statistiken).

## Entwicklung

```bash
npm run install:all   # Root + client + server
npm run cards         # team.json → cards.json + WebP-Fotos (braucht next-theater lokal)
npm test              # Engine-Tests (Vitest, inkl. 1000-Partien-Simulation)
npm run dev:server    # Server auf :3001
npm run dev:client    # Vite-Dev-Server auf :5173 (proxied Sockets zu :3001)
```

Smoke-Test (komplette Partie über echte Sockets): `cd server && npm run smoke`

## Architektur

```
shared/engine/   Pure Game-Engine (Reducer, seeded RNG, Redaction) – Server-autoritativ
shared/data/     cards.json (generiert), scenes.ts, team.json-Snapshot
scripts/         build-cards.ts – Karten-Pipeline aus Website-Daten
server/          Express + Socket.IO, RoomManager (Timer, Autopilot, Reconnect), node:sqlite
client/          React 19 + Vite + Tailwind v4
```

## Deployment

```bash
docker build -t rampenlicht .
docker run -p 3001:3001 -v rampenlicht-data:/data rampenlicht
```

Ein Image, ein Port (statisches Frontend + Sockets), SQLite im Volume `/data`.
