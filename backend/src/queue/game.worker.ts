import { drawCard, getPlayers, getTurn, switchTurn, clearRoom, recordMove, getMoves } from '../services/game.service';
import { Worker } from 'bullmq';
import { redis } from '../config/redis';
import { saveGameResults } from '../services/persistence.service';

export const gameWorker = new Worker(
  'game-queue',
  async (job) => {
    const { roomId, socketId } = job.data;

    const players = await getPlayers(roomId);
    const turn = await getTurn(roomId);

    if (players[turn]?.id !== socketId) {
      return { error: 'Not your turn' };
    }

    const card = await drawCard(roomId);
    
    if (!card) {
      console.log(`Deck empty in room ${roomId}. Saving game results.`);
      const moves = await getMoves(roomId);
      await saveGameResults(roomId, players, null, moves);
      await clearRoom(roomId);
      return { error: 'No cards left' };
    }

    // Record the move (updates occurrences and history in Redis)
    const moves = await recordMove(roomId, socketId, card);

    // WIN condition (Ace of Hearts)
    if (card.value === 'A' && card.suit === 'hearts') {
      console.log(`Player ${socketId} drew Ace of Hearts in room ${roomId}. Saving winner.`);
      await saveGameResults(roomId, players, socketId, moves);
      await clearRoom(roomId);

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
