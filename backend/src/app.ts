import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { addPlayer, createGame, clearRoom, getPlayers, removePlayer, clearAllRooms } from './services/game.service';
import { gameQueue } from './queue/game.queue';
import { gameWorker } from './queue/game.worker';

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
  socket.on('join-game', async (roomId: string) => {
    console.log(`Socket ${socket.id} joining room ${roomId}`);
    
    // 1. Reconcile Redis state with actual connected sockets
    let players = await getPlayers(roomId);
    if (players.length > 0) {
      const activeSockets = await io.in(roomId).fetchSockets();
      const activeIds = new Set(activeSockets.map((s) => s.id));
      
      const reconciled = players.filter((id: string) => activeIds.has(id));
      if (reconciled.length !== players.length) {
        console.log(`Reconciling room ${roomId}. Removed ${players.length - reconciled.length} stale sessions.`);
        for (const staleId of players.filter((id: string) => !activeIds.has(id))) {
          await removePlayer(roomId, staleId);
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

    players = await addPlayer(roomId, socket.id);

    if (!players) {
      socket.emit('room-full');
      return;
    }

    io.to(roomId).emit('players', players);

    if (players.length === 2) {
      console.log(`Room ${roomId} filled. Starting game.`);
      io.to(roomId).emit('game-start');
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

// Worker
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
});

// MongoDB connection
export const connectDB = async () => {
  await mongoose.connect(process.env.MONGODB_URI!);
  console.log('MongoDB connected');
};

// Start server
const PORT = 5000;

server.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  await clearAllRooms();
  await connectDB();
});
