import { redis } from '../config/redis';
import { turnTimerQueue } from '../queue/game.queue';
import { Card, createDeck, shuffleDeck } from '../utils/deck';

const GAME_PREFIX = 'game:';

export const createGame = async (roomId: string) => {
  const deck = shuffleDeck(createDeck());

  await redis.set(`${GAME_PREFIX}${roomId}:deck`, JSON.stringify(deck), 'EX', 86400);
  await redis.set(`${GAME_PREFIX}${roomId}:turn`, '0', 'EX', 86400);
  await redis.set(`${GAME_PREFIX}${roomId}:players`, JSON.stringify([]), 'EX', 86400);
};

export const addPlayer = async (roomId: string, player: { id: string; name: string }) => {
  const key = `${GAME_PREFIX}${roomId}:players`;

  const players = JSON.parse((await redis.get(key)) || '[]');

  if (players.length >= 2) {
    return null;
  }

  players.push(player);
  await redis.set(key, JSON.stringify(players), 'EX', 86400);

  return players;
};

export const getPlayers = async (roomId: string) => {
  const players = await redis.get(`${GAME_PREFIX}${roomId}:players`);
  return players ? JSON.parse(players) : [];
};

export const drawCard = async (roomId: string): Promise<Card | null> => {
  const key = `${GAME_PREFIX}${roomId}:deck`;

  const deck: Card[] = JSON.parse((await redis.get(key)) || '[]');

  if (deck.length === 0) return null;

  const card = deck.pop();
  await redis.set(key, JSON.stringify(deck), 'EX', 86400);
  return card ?? null;
};

export const getTurn = async (roomId: string) => {
  return Number(await redis.get(`${GAME_PREFIX}${roomId}:turn`));
};

export const switchTurn = async (roomId: string) => {
  const current = await getTurn(roomId);
  const next = current === 0 ? 1 : 0;

  await redis.set(`${GAME_PREFIX}${roomId}:turn`, next.toString(), 'EX', 86400);
  return next;
};

export const removePlayer = async (roomId: string, socketId: string) => {
  const key = `${GAME_PREFIX}${roomId}:players`;
  const playersStr = await redis.get(key);
  if (!playersStr) return [];

  const players: { id: string; name: string }[] = JSON.parse(playersStr);
  const updated = players.filter((p) => p.id !== socketId);
  await redis.set(key, JSON.stringify(updated), 'EX', 86400);
  return updated;
};

export const clearRoom = async (roomId: string) => {
  const keys = await redis.keys(`${GAME_PREFIX}${roomId}:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
    console.log(`CLEANUP: Cleared ${keys.length} keys for room ${roomId}`);
  }
};

export const clearAllRooms = async () => {
  const keys = await redis.keys(`${GAME_PREFIX}*`);
  if (keys.length > 0) {
    await redis.del(...keys);
    console.log(`DEBUG: Cleared ${keys.length} stale Redis keys on startup.`);
  }
};

export const recordMove = async (roomId: string, socketId: string, card: Card) => {
  const movesKey = `${GAME_PREFIX}${roomId}:moves`;
  const occKey = `${GAME_PREFIX}${roomId}:occurrence:${socketId}`;

  // Update Occurrence
  const currentOcc = JSON.parse((await redis.get(occKey)) || '{}');
  const cardKey = `${card.value}-${card.suit}`;
  currentOcc[cardKey] = (currentOcc[cardKey] || 0) + 1;
  await redis.set(occKey, JSON.stringify(currentOcc), 'EX', 86400);

  // Update Moves
  const moves = JSON.parse((await redis.get(movesKey)) || '[]');
  moves.push({ player: socketId, card });
  await redis.set(movesKey, JSON.stringify(moves), 'EX', 86400);

  return moves;
};

export const getMoves = async (roomId: string) => {
  const movesKey = `${GAME_PREFIX}${roomId}:moves`;
  return JSON.parse((await redis.get(movesKey)) || '[]');
};

export const scheduleTurnTimer = async (roomId: string, socketId: string) => {
  try {
    const movesKey = `${GAME_PREFIX}${roomId}:moves`;
    const movesValue = await redis.get(movesKey);
    const moves = JSON.parse(movesValue || '[]');
    const moveCount = moves.length;

    await turnTimerQueue.add(
      'turn-timeout',
      { roomId, socketId, moveCountAtStart: moveCount },
      { delay: 15000 },
    );
  } catch (err) {
    console.error('ERROR in scheduleTurnTimer:', err);
  }
};
