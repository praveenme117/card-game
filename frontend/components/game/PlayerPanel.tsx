"use client";

import { CardType } from "@/types/game";
import CardDisplay from "./CardDisplay";
import TurnBadge from "./TurnBadge";

interface PlayerPanelProps {
  id: string;
  name: string;
  myId: string;
  isActive: boolean;
  card: CardType | null;
  historyLength: number;
  currentTurn: number;
  isMyTurn: boolean;
  gameEnded: boolean;
  opponentLeft: boolean;
  onDraw: () => void;
}

export default function PlayerPanel({
  id,
  name,
  myId,
  isActive,
  card,
  historyLength,
  currentTurn,
  isMyTurn,
  gameEnded,
  opponentLeft,
  onDraw,
}: PlayerPanelProps) {
  const isMe = id === myId;
  const shortId = id ? "..." + id.slice(-6) : "—";

  return (
    <div className={`player-panel ${isActive ? "active-player" : ""}`}>
      <div className="player-label">{isMe ? "You" : name}</div>
      <div className="player-id">{shortId}</div>

      {isActive && (
        <TurnBadge
          key={`${currentTurn}-${historyLength}`}
          isMe={isMe}
          timeLeftInitial={15}
        />
      )}

      <CardDisplay card={card} />

      {isMe && (
        <button
          className="draw-btn"
          onClick={onDraw}
          disabled={!isMyTurn || gameEnded || opponentLeft}
        >
          {isMyTurn ? "Draw Card" : "Wait..."}
        </button>
      )}
    </div>
  );
}
