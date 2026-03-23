"use client";

export default function Disconnect() {
  return (
    <div className="winner-overlay">
      <div className="winner-box">
        <h2 style={{ color: "#e74c3c" }}>Opponent Left</h2>
        <p>Your opponent disconnected from the game.</p>
        <button onClick={() => window.location.reload()}>Back to Lobby</button>
      </div>
    </div>
  );
}
