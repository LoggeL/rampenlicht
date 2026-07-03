import express from 'express';
import { createServer } from 'http';
import path from 'path';
import { Server } from 'socket.io';
import cardsJson from '../../shared/data/cards.json';
import type { CardsData } from '../../shared/engine/cards';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/types';
import { authRouter, saveMatchResult, userIdForToken } from './auth/routes';
import { RoomManager, type Room } from './rooms/roomManager';
import { broadcastRoom, registerHandlers } from './socket/handlers';
import type { GameEndResult } from '../../shared/types';

const cards = cardsJson as CardsData;

const app = express();
app.use(express.json());

const publicPath = process.env.PUBLIC_DIR || path.join(__dirname, '../public');
app.use(express.static(publicPath));
app.use('/api', authRouter);

const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

// FAST_TIMERS: beschleunigte Phasen für Tests
const timings = process.env.FAST_TIMERS
  ? { commit: 5, reveal: 0.2, aktEnd: 0.3 }
  : undefined;

const manager: RoomManager = new RoomManager(
  cards,
  {
    onRoomUpdated: (room: Room) => broadcastRoom(io, manager, room),
    onGameEnded: (room: Room, result: GameEndResult) => {
      for (const p of room.players) {
        if (p.socketId) io.to(p.socketId).emit('gameEnded', result);
      }
      // Ergebnisse für eingeloggte Spieler persistieren
      for (const p of room.players) {
        if (p.userId === null || !room.game) continue;
        const seat = room.game.players.find((g) => g.id === p.playerId);
        const placement = result.placements.findIndex((r) => r.playerId === p.playerId) + 1;
        if (!seat || placement === 0) continue;
        // Lieblingsschauspieler = häufigster Einsatz dieser Partie
        const counts = new Map<string, number>();
        for (const id of seat.deployedHistory) counts.set(id, (counts.get(id) ?? 0) + 1);
        const fav = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
        try {
          saveMatchResult({
            userId: p.userId,
            roomCode: room.code,
            playerCount: room.players.length,
            placement,
            applaus: seat.applaus,
            szenenGewonnen: seat.scenesWon,
            lieblingsSchauspieler: fav,
          });
        } catch (e) {
          console.error('match_results insert fehlgeschlagen:', e);
        }
      }
    },
  },
  timings
);

// Optionaler Account: Session-Token im Socket-Handshake → userId
io.use((socket, next) => {
  const token = (socket.handshake.auth as { token?: unknown })?.token;
  (socket.data as { userId: number | null }).userId = userIdForToken(token);
  next();
});

registerHandlers(io, manager);

// SPA-Fallback
app.get('/{*path}', (_req, res) => {
  res.sendFile(path.join(publicPath, 'index.html'));
});

const PORT = Number(process.env.PORT) || 3001;
httpServer.listen(PORT, () => {
  console.log(`Rampenlicht-Server läuft auf Port ${PORT}`);
});

export { app, httpServer, io, manager };
