"use client";

import { useEffect, useRef } from "react";
import { DrawEvent, SUIT_SYMBOL, RED_SUITS, PlayerType } from "@/types/game";

export default function HistoryLog({
  history,
  myId,
  players,
}: {
  history: DrawEvent[];
  myId: string;
  players: PlayerType[];
}) {
  const historyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (historyRef.current) {
      historyRef.current.scrollTop = historyRef.current.scrollHeight;
    }
  }, [history]);

  if (history.length === 0) return null;

  return (
    <div className="history-section">
      <h3>Card History</h3>
      <div className="history-log" ref={historyRef}>
        {history.map((entry, i) => {
          const symbol = SUIT_SYMBOL[entry.card.suit] ?? entry.card.suit;
          const isRed = RED_SUITS.has(entry.card.suit);
          return (
            <div className="log-item" key={i}>
              <strong>{entry.player === myId ? "You" : players.find(p => p.id === entry.player)?.name || "Opponent"}</strong>
              {" drew "}
              <strong>
                {entry.card.value}{" "}
                <span className={isRed ? "suit-red" : "suit-black"}>
                  {symbol}
                </span>
              </strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}
