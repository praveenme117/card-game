import { redis } from '../config/redis';
import { Card, createDeck, shuffleDeck } from '../utils/deck';

const GAME_PREFIX = 'game:';

export const createGame = async (roomId: string) => {
  const deck = shuffleDeck(createDeck());

  await redis.set(`${GAME_PREFIX}${roomId}:deck`, JSON.stringify(deck));
  await redis.set(`${GAME_PREFIX}${roomId}:turn`, '0');
  await redis.set(`${GAME_PREFIX}${roomId}:players`, JSON.stringify([]));
};

export const addPlayer = async (roomId: string, socketId: string) => {
  const key = `${GAME_PREFIX}${roomId}:players`;

  const players = JSON.parse((await redis.get(key)) || '[]');

  if (players.length >= 2) {
    return null;
  }

  players.push(socketId);
  await redis.set(key, JSON.stringify(players));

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
  await redis.set(key, JSON.stringify(deck));
  return card ?? null;
};

export const getTurn = async (roomId: string) => {
  return Number(await redis.get(`${GAME_PREFIX}${roomId}:turn`));
};

export const switchTurn = async (roomId: string) => {
  const current = await getTurn(roomId);
  const next = current === 0 ? 1 : 0;

  await redis.set(`${GAME_PREFIX}${roomId}:turn`, next.toString());
  return next;
};

export const removePlayer = async (roomId: string, socketId: string) => {
  const key = `${GAME_PREFIX}${roomId}:players`;
  const playersStr = await redis.get(key);
  if (!playersStr) return [];
  
  const players: string[] = JSON.parse(playersStr);
  const updated = players.filter((id) => id !== socketId);
  await redis.set(key, JSON.stringify(updated));
  return updated;
};

export const clearRoom = async (roomId: string) => {
  await redis.del(`${GAME_PREFIX}${roomId}:players`);
  await redis.del(`${GAME_PREFIX}${roomId}:deck`);
  await redis.del(`${GAME_PREFIX}${roomId}:turn`);
};

export const clearAllRooms = async () => {
  const keys = await redis.keys(`${GAME_PREFIX}*`);
  if (keys.length > 0) {
    await redis.del(...keys);
    console.log(`DEBUG: Cleared ${keys.length} stale Redis keys on startup.`);
  }
};

