import { Queue } from 'bullmq';
import { redis } from '../config/redis';

export const gameQueue = new Queue('game-queue', {
  connection: redis as any,
});
