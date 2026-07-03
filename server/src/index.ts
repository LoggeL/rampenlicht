import express from 'express';
import { createServer } from 'http';
import path from 'path';
import { Server } from 'socket.io';
import cardsJson from '../../shared/data/cards.json';
import type { CardsData } from '../../shared/engine/cards';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/types';
import { RoomManager, type Room } from './rooms/roomManager';
import { broadcastRoom, registerHandlers } from './socket/handlers';
import type { GameEndResult } from '../../shared/types';

const cards = cardsJson as CardsData;

const app = express();
app.use(express.json());

const publicPath = process.env.PUBLIC_DIR || path.join(__dirname, '../public');
app.use(express.static(publicPath));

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
    },
  },
  timings
);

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
