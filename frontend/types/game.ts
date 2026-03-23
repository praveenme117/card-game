export interface PlayerType {
  id: string;
  name: string;
}

export interface CardType {
  value: string;
  suit: string;
}

export interface DrawEvent {
  player: string;
  card: CardType;
}

export const SUIT_SYMBOL: Record<string, string> = {
  Hearts: "♥",
  Diamonds: "♦",
  Clubs: "♣",
  Spades: "♠",
};

export const RED_SUITS = new Set(["Hearts", "Diamonds"]);
