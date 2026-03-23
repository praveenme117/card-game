"use client";

import { CardType, SUIT_SYMBOL, PlayerType } from "@/types/game";

export default function Winner({
  winner,
  myId,
  winnerCard,
  players,
}: {
  winner: string;
  myId: string;
  winnerCard: CardType | null;
  players: PlayerType[];
}) {
  const winnerName = players.find((p) => p.id === winner)?.name || "Your opponent";
  return (
    <div className="winner-overlay">
      <div className="winner-box">
        <h2>🏆 Winner!</h2>
        <p>{winner === myId ? "You won!" : `${winnerName} won!`}</p>
        {winnerCard && (
          <div className="winner-card">
            {SUIT_SYMBOL[winnerCard.suit]} {winnerCard.value} of{" "}
            {winnerCard.suit}
          </div>
        )}
        <p style={{ fontSize: "0.85rem", color: "#888" }}>
          The Ace of Hearts wins the game!
        </p>
        <button onClick={() => window.location.reload()}>Play Again</button>
      </div>
    </div>
  );
}
