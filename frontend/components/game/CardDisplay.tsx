"use client";

import { CardType, SUIT_SYMBOL, RED_SUITS } from "@/types/game";

export default function CardDisplay({ card }: { card: CardType | null }) {
  if (!card) {
    return <div className="card-placeholder">🂠</div>;
  }
  const symbol = SUIT_SYMBOL[card.suit] ?? card.suit;
  const isRed = RED_SUITS.has(card.suit);
  return (
    <div className={`card-display ${isRed ? "red" : "black"}`}>
      <span>{card.value}</span>
      <span style={{ fontSize: "1rem" }}>{symbol}</span>
    </div>
  );
}
