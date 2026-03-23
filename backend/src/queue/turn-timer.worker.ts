import { Worker } from 'bullmq';
import { redis } from '../config/redis';
import { gameQueue } from './game.queue';

const GAME_PREFIX = 'game:';

export const turnTimerWorker = new Worker(
  'turn-timer',
  async (job) => {
    const { roomId, socketId, moveCountAtStart } = job.data;

    // Check if the game state has changed
    const movesKey = `${GAME_PREFIX}${roomId}:moves`;
    const moves = JSON.parse((await redis.get(movesKey)) || '[]');

    if (moves.length !== moveCountAtStart) {
      return;
    }

    // Still the same turn, trigger auto-draw
    await gameQueue.add('play-turn', {
      roomId,
      socketId,
    });
  },
  {
    connection: redis as any,
  },
);
