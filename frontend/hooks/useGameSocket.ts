"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { socket } from "@/lib/socket";
import { CardType, DrawEvent, PlayerType } from "@/types/game";

export function useGameSocket(roomId: string, initialPlayers: PlayerType[]) {
  const [players, setPlayers] = useState<PlayerType[]>(initialPlayers);
  const [currentTurn, setCurrentTurn] = useState<number>(0);
  const [playerCards, setPlayerCards] = useState<Record<string, CardType | null>>({});
  const [history, setHistory] = useState<DrawEvent[]>([]);
  const [winner, setWinner] = useState<string | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [myId, setMyId] = useState<string>(socket.id ?? "");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    const onConnect = () => setMyId(socket.id ?? "");
    socket.on("connect", onConnect);

    socket.on("players", (newPlayers: PlayerType[]) => setPlayers(newPlayers));
    socket.on("game-start", () => setCurrentTurn(0));
    socket.on("card-drawn", (data: { player: string; card: CardType }) => {
      setPlayerCards((prev) => ({ ...prev, [data.player]: data.card }));
      setHistory((prev) => [...prev, { player: data.player, card: data.card }]);
    });
    socket.on("turn-changed", (newTurn: number) => setCurrentTurn(newTurn));
    socket.on("winner", (winnerId: string) => setWinner(winnerId));
    socket.on("not-your-turn", () => showToast("It's not your turn!"));
    socket.on("opponent-left", () => {
      setOpponentLeft(true);
      showToast("Opponent disconnected!");
    });

    return () => {
      socket.off("connect", onConnect);
      socket.off("players");
      socket.off("game-start");
      socket.off("card-drawn");
      socket.off("turn-changed");
      socket.off("winner");
      socket.off("not-your-turn");
      socket.off("opponent-left");
    };
  }, [showToast]);

  const handleDraw = useCallback(() => {
    socket.emit("draw-card", roomId);
  }, [roomId]);

  const winnerCard = useMemo<CardType | null>(() => {
    if (!winner || history.length === 0) return null;
    return history[history.length - 1].card;
  }, [winner, history]);

  const isMyTurn = useMemo(() => 
    players.length === 2 && players[currentTurn]?.id === myId,
    [players, currentTurn, myId]
  );

  return {
    players,
    currentTurn,
    playerCards,
    history,
    winner,
    winnerCard,
    opponentLeft,
    toast,
    myId,
    handleDraw,
    isMyTurn
  };
}
