import { Queue } from 'bullmq';
import { redis } from '../config/redis';

export const gameQueue = new Queue('game-queue', {
  connection: redis as any,
});

export const turnTimerQueue = new Queue('turn-timer', {
  connection: redis as any,
});
