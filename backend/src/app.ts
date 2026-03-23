import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import {
  addPlayer,
  createGame,
  clearRoom,
  getPlayers,
  removePlayer,
  clearAllRooms,
  getMoves,
  scheduleTurnTimer,
} from './services/game.service';
import { saveGameResults } from './services/persistence.service';
import { gameQueue } from './queue/game.queue';
import { gameWorker } from './queue/game.worker';
import { turnTimerWorker } from './queue/turn-timer.worker';
import { redis } from './config/redis';

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
  },
});

app.get('/', (req, res) => {
  res.send('Game server running');
});

// Track which room each socket is in so we can clean up on disconnect
const socketRooms = new Map<string, string>();

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join game
  socket.on('join-game', async ({ roomId, username }: { roomId: string; username: string }) => {
    console.log(`Socket ${socket.id} joining room ${roomId}`);

    // 1. Reconcile Redis state with actual connected sockets
    let players = await getPlayers(roomId);
    if (players.length > 0) {
      const activeSockets = await io.in(roomId).fetchSockets();
      const activeIds = new Set(activeSockets.map((s) => s.id));

      const reconciled = players.filter((p: any) => activeIds.has(p.id));
      if (reconciled.length !== players.length) {
        console.log(
          `Reconciling room ${roomId}. Removed ${players.length - reconciled.length} stale sessions.`,
        );
        for (const stale of players.filter((p: any) => !activeIds.has(p.id))) {
          await removePlayer(roomId, stale.id);
        }
        players = reconciled;
      }
    }

    socket.join(roomId);
    socketRooms.set(socket.id, roomId);

    // Create/reset game when room is empty
    if (players.length === 0) {
      await createGame(roomId);
    }

    players = await addPlayer(roomId, { id: socket.id, name: username });

    if (!players) {
      socket.emit('room-full');
      return;
    }

    io.to(roomId).emit('players', players);

    if (players.length === 2) {
      io.to(roomId).emit('game-start');
      await scheduleTurnTimer(roomId, players[0].id);
    }
  });

  // Draw card
  socket.on('draw-card', async (roomId: string) => {
    await gameQueue.add('play-turn', {
      roomId,
      socketId: socket.id,
    });
  });

  socket.on('disconnect', async () => {
    console.log('User disconnected:', socket.id);

    const roomId = socketRooms.get(socket.id);
    socketRooms.delete(socket.id);

    if (!roomId) return;

    // Save partial game if moves were made
    const players = await getPlayers(roomId);
    const moves = await getMoves(roomId);

    if (moves.length > 0) {
      console.log(`Saving partial game for room ${roomId} (Abandoned)`);
      await saveGameResults(roomId, players, null, moves);
    }

    const remaining = await removePlayer(roomId, socket.id);

    if (remaining.length === 0) {
      // Last player left — clear the room so it can be reused
      await clearRoom(roomId);
      console.log(`Room ${roomId} cleared`);
    } else {
      // Notify the remaining player and reset the room state
      io.to(roomId).emit('players', remaining);
      io.to(roomId).emit('opponent-left');
      // Reset the room so the remaining player can start fresh
      await clearRoom(roomId);
    }
  });
});

// Workers
gameWorker.on('error', (err) => console.error('Game Worker Error:', err));
turnTimerWorker.on('error', (err) => console.error('Timer Worker Error:', err));
turnTimerWorker.on('failed', (job, err) => console.error(`Timer Job ${job?.id} failed:`, err));

gameWorker.on('completed', (job, result) => {
  const { roomId, socketId } = job.data;

  if (result?.error) {
    io.to(socketId).emit('not-your-turn');
    return;
  }

  if (result?.winner) {
    io.to(roomId).emit('card-drawn', {
      player: result.winner,
      card: result.card,
    });

    io.to(roomId).emit('winner', result.winner);
    return;
  }

  io.to(roomId).emit('card-drawn', {
    player: result.player,
    card: result.card,
  });

  io.to(roomId).emit('turn-changed', result.nextTurn);

  // START TIMER FOR NEXT PLAYER
  getPlayers(roomId).then((players) => {
    if (players[result.nextTurn]) {
      scheduleTurnTimer(roomId, players[result.nextTurn].id);
    }
  });
});

// MongoDB connection
export const connectDB = async () => {
  await mongoose.connect(process.env.MONGODB_URI!);
  console.log('MongoDB connected');
};

// Start server

server.listen(process.env.PORT, async () => {
  console.log(`Server running on port ${process.env.PORT}`);
  await clearAllRooms();
  await connectDB();
});
