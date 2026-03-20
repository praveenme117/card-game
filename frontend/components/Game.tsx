"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { socket } from "@/lib/socket";

interface CardType {
  value: string;
  suit: string;
}

interface DrawEvent {
  player: string;
  card: CardType;
}

const SUIT_SYMBOL: Record<string, string> = {
  Hearts: "♥",
  Diamonds: "♦",
  Clubs: "♣",
  Spades: "♠",
};

const RED_SUITS = new Set(["Hearts", "Diamonds"]);

function CardDisplay({ card }: { card: CardType | null }) {
  if (!card) {
    return <div className="card-placeholder">🂠</div>;
  }
  const symbol = SUIT_SYMBOL[card.suit] ?? card.suit;
  const isRed = RED_SUITS.has(card.suit);
  return (
    <div className={`card-display ${isRed ? "red" : "black"}`}>
      <span>{card.value}</span>
      <span style={{ fontSize: "1.4rem" }}>{symbol}</span>
    </div>
  );
}

export default function Game({
  roomId,
  initialPlayers,
}: {
  roomId: string;
  initialPlayers: string[];
}) {
  // Seed players from prop so we don't miss the socket event that already fired
  const [players, setPlayers] = useState<string[]>(initialPlayers);
  const [currentTurn, setCurrentTurn] = useState<number>(0);
  const [playerCards, setPlayerCards] = useState<Record<string, CardType | null>>({});
  const [history, setHistory] = useState<DrawEvent[]>([]);
  const [winner, setWinner] = useState<string | null>(null);
  const [opponentLeft, setOpponentLeft] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  // myId must be reactive — socket.id is undefined until the socket connects
  const [myId, setMyId] = useState<string>(socket.id ?? "");

  // Derive winnerCard from history — no separate effect needed
  const winnerCard = useMemo<CardType | null>(() => {
    if (!winner || history.length === 0) return null;
    return history[history.length - 1].card;
  }, [winner, history]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    // Capture socket ID on connect/reconnect (it may not be set yet on first render)
    const onConnect = () => setMyId(socket.id ?? "");
    socket.on("connect", onConnect);

    socket.on("players", (newPlayers: string[]) => {
      setPlayers(newPlayers);
    });

    socket.on("game-start", () => {
      setCurrentTurn(0);
    });

    socket.on("card-drawn", (data: { player: string; card: CardType }) => {
      setPlayerCards((prev) => ({ ...prev, [data.player]: data.card }));
      setHistory((prev) => [...prev, { player: data.player, card: data.card }]);
    });

    socket.on("turn-changed", (newTurn: number) => {
      setCurrentTurn(newTurn);
    });

    socket.on("winner", (winnerId: string) => {
      setWinner(winnerId);
    });

    socket.on("not-your-turn", () => {
      showToast("It's not your turn!");
    });

    socket.on("opponent-left", () => {
      setOpponentLeft(true);
      showToast("Opponent disconnected!");
    });

    return () => {
      socket.off("players");
      socket.off("game-start");
      socket.off("card-drawn");
      socket.off("turn-changed");
      socket.off("winner");
      socket.off("not-your-turn");
      socket.off("opponent-left");
    };
  }, [showToast]);

  // Scroll history to bottom on new entry
  useEffect(() => {
    if (historyRef.current) {
      historyRef.current.scrollTop = historyRef.current.scrollHeight;
    }
  }, [history]);

  const handleDraw = () => {
    socket.emit("draw-card", roomId);
  };

  const isMyTurn = players.length === 2 && players[currentTurn] === myId;

  const shortId = (id: string) => (id ? "..." + id.slice(-6) : "—");

  const renderPlayer = (id: string) => {
    const isActive = players[currentTurn] === id;
    const isMe = id === myId;

    return (
      <div
        key={id}
        className={`player-panel ${isActive ? "active-player" : ""}`}
      >
        <div className="player-label">{isMe ? "You" : "Opponent"}</div>
        <div className="player-id">{shortId(id)}</div>

        {isActive && <div className="turn-badge">● Your Turn</div>}

        <CardDisplay card={playerCards[id] ?? null} />

        {isMe && (
          <button
            className="draw-btn"
            onClick={handleDraw}
            disabled={!isMyTurn || !!winner || opponentLeft}
          >
            {isMyTurn ? "Draw Card" : "Wait..."}
          </button>
        )}
      </div>
    );
  };

  // Still waiting for second player (edge case: if Game rendered before initialPlayers arrived)
  if (players.length < 2) {
    return (
      <div className="game-container">
        <h2 className="game-title">
          Room: <span>{roomId}</span>
        </h2>
        <p className="status-bar">Waiting for opponent to join...</p>
      </div>
    );
  }

  const p1 = players[0];
  const p2 = players[1];
  const activeSocketLabel =
    players[currentTurn] === myId ? "your turn" : "opponent's turn";

  return (
    <div className="game-container">
      <h2 className="game-title">
        ♠ High Card — Room: <span>{roomId}</span>
      </h2>

      <p className="status-bar">
        {winner ? (
          "Game Over!"
        ) : opponentLeft ? (
          <span style={{ color: "#e74c3c" }}>Opponent disconnected</span>
        ) : (
          <span className={players[currentTurn] === myId ? "your-turn" : ""}>
            It is {activeSocketLabel}
          </span>
        )}
      </p>

      <div className="players-row">
        {renderPlayer(p1)}
        <div className="vs-divider">VS</div>
        {renderPlayer(p2)}
      </div>

      {history.length > 0 && (
        <div className="history-section">
          <h3>Card History</h3>
          <div className="history-log" ref={historyRef}>
            {history.map((entry, i) => {
              const symbol = SUIT_SYMBOL[entry.card.suit] ?? entry.card.suit;
              const isRed = RED_SUITS.has(entry.card.suit);
              return (
                <div className="log-item" key={i}>
                  <strong>{entry.player === myId ? "You" : "Opponent"}</strong>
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
      )}

      {/* Winner Overlay */}
      {winner && (
        <div className="winner-overlay">
          <div className="winner-box">
            <h2>🏆 Winner!</h2>
            <p>{winner === myId ? "You won!" : "Your opponent won!"}</p>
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
      )}

      {/* Opponent left overlay */}
      {opponentLeft && !winner && (
        <div className="winner-overlay">
          <div className="winner-box">
            <h2 style={{ color: "#e74c3c" }}>Opponent Left</h2>
            <p>Your opponent disconnected from the game.</p>
            <button onClick={() => window.location.reload()}>
              Back to Lobby
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
