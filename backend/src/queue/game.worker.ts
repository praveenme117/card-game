import { drawCard, getPlayers, getTurn, switchTurn } from '../services/game.service';
import { Worker } from 'bullmq';
import { redis } from '../config/redis';
import { GameModel } from '../models/Game';
import { PlayerModel } from '../models/Player';

const GAME_PREFIX = 'game:';

export const gameWorker = new Worker(
  'game-queue',
  async (job) => {
    const { roomId, socketId } = job.data;

    const players = await getPlayers(roomId);
    const turn = await getTurn(roomId);

    if (players[turn] !== socketId) {
      return { error: 'Not your turn' };
    }

    const card = await drawCard(roomId);

    if (!card) {
      return { error: 'No cards left' };
    }

    // Track occurance
    const occKey = `${GAME_PREFIX}${roomId}:occurrence:${socketId}`;
    const current = JSON.parse((await redis.get(occKey)) || '{}');

    const cardKey = `${card?.value}-${card?.suit}`;
    current[cardKey] = (current[cardKey] || 0) + 1;

    await redis.set(occKey, JSON.stringify(current));

    //Track moves
    const movesKey = `${GAME_PREFIX}${roomId}:moves`;
    const moves = JSON.parse((await redis.get(movesKey)) || '[]');

    moves.push({
      player: socketId,
      card,
    });

    await redis.set(movesKey, JSON.stringify(moves));

    // WIN condition
    if (card.value === 'A' && card.suit === 'hearts') {
      // Get occurrences
      const occData: any = {};

      for (const player of players) {
        const key = `${GAME_PREFIX}${roomId}:occurrence:${player}`;
        occData[player] = JSON.parse((await redis.get(key)) || '{}');
      }

      // Save game
      await GameModel.create({
        roomId,
        players,
        winner: socketId,
        moves,
        occurrences: occData,
      });

      // Update player stats
      for (const player of players) {
        await PlayerModel.findOneAndUpdate(
          { socketId: player },
          {
            $inc: {
              gamesPlayed: 1,
              ...(player === socketId && { wins: 1 }),
            },
          },
          { upsert: true },
        );
      }

      // Cleanup Redis
      await redis.del(`${GAME_PREFIX}${roomId}:deck`);
      await redis.del(`${GAME_PREFIX}${roomId}:turn`);
      await redis.del(`${GAME_PREFIX}${roomId}:players`);
      await redis.del(`${GAME_PREFIX}${roomId}:moves`);

      for (const player of players) {
        await redis.del(`${GAME_PREFIX}${roomId}:occurrence:${player}`);
      }

      return {
        winner: socketId,
        card,
      };
    }

    const nextTurn = await switchTurn(roomId);

    return {
      card,
      player: socketId,
      nextTurn,
    };
  },
  {
    connection: redis as any,
  },
);
