import { redis } from '../config/redis';
import { GameModel } from '../models/Game';
import { PlayerModel } from '../models/Player';

const GAME_PREFIX = 'game:';

export const saveGameResults = async (roomId: string, players: { id: string, name: string }[], winnerId: string | null, moves: any[]) => {
  try {
    const occData: any = {};
    for (const player of players) {
      const key = `${GAME_PREFIX}${roomId}:occurrence:${player.id}`;
      occData[player.name] = JSON.parse((await redis.get(key)) || '{}');
    }

    // Save game document
    const game = await GameModel.create({
      roomId,
      players: players.map((p) => p.name),
      winner: winnerId ? players.find((p) => p.id === winnerId)?.name : null,
      moves: moves.map((m) => ({
        ...m,
        player: players.find((p) => p.id === m.player)?.name || m.player,
      })),
      occurrences: occData,
    });
    console.log(`MongoDB: Saved game ${game._id} for room ${roomId}`);

    // Update player stats
    for (const player of players) {
      await PlayerModel.findOneAndUpdate(
        { username: player.name },
        {
          $inc: {
            gamesPlayed: 1,
            ...(winnerId && player.id === winnerId && { wins: 1 }),
          },
        },
        { upsert: true }
      );
    }
    console.log(`MongoDB: Updated stats for players in room ${roomId}`);
    return game;
  } catch (err) {
    console.error('CRITICAL: MongoDB Save Failed:', err);
    throw err;
  }
};
