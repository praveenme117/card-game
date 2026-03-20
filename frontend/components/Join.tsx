"use client";

import { useEffect, useState } from "react";
import { socket } from "../lib/socket";

export default function Join({ onJoin }: { onJoin: (room: string, players: string[]) => void }) {
  const [roomId, setRoomId] = useState("");
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);

  const handleJoin = () => {
    if (!roomId.trim()) return;
    setError("");
    setWaiting(true);
    socket.emit("join-game", roomId);
  };

  useEffect(() => {
    socket.on("players", (players: string[]) => {
      // Only transition to game screen when both players are present
      if (players.length === 2) {
        onJoin(roomId, players);
      }
    });

    socket.on("room-full", () => {
      setError("Room is full. Try a different Room ID.");
      setWaiting(false);
    });

    return () => {
      socket.off("players");
      socket.off("room-full");
    };
  }, [roomId, onJoin]);

  return (
    <div className="join-container">
      <h1>♠ High Card Game</h1>
      <p style={{ color: "#aaa", fontSize: "0.9rem" }}>
        Draw a card. Get the Ace of Hearts. Win.
      </p>

      <input
        value={roomId}
        onChange={(e) => setRoomId(e.target.value)}
        placeholder="Enter Room ID"
        onKeyDown={(e) => e.key === "Enter" && handleJoin()}
        disabled={waiting}
      />

      <button onClick={handleJoin} disabled={waiting}>
        {waiting ? "Waiting for opponent..." : "Join Room"}
      </button>

      {error && <p className="error">{error}</p>}
      {waiting && !error && (
        <p className="waiting">Share the Room ID with your opponent!</p>
      )}
    </div>
  );
}
