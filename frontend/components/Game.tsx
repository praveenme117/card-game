"use client";

import { useGameSocket } from "@/hooks/useGameSocket";
import PlayerPanel from "./game/PlayerPanel";
import HistoryLog from "./game/HistoryLog";
import Winner from "./game/Winner";
import Disconnect from "./game/Disconnect";
import { PlayerType } from "@/types/game";

export default function Game({
  roomId,
  initialPlayers,
}: {
  roomId: string;
  initialPlayers: PlayerType[];
}) {
  const {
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
    isMyTurn,
  } = useGameSocket(roomId, initialPlayers);

  // Still waiting for second player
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

  const activeSocketLabel =
    players[currentTurn]?.id === myId ? "your turn" : "opponent's turn";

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
          <span className={players[currentTurn]?.id === myId ? "your-turn" : ""}>
            It is {activeSocketLabel}
          </span>
        )}
      </p>

      <div className="players-row">
        {players.map((player, index) => (
          <div key={player.id} style={{ display: "contents" }}>
            <PlayerPanel
              id={player.id}
              name={player.name}
              myId={myId}
              isActive={currentTurn === index}
              card={playerCards[player.id] ?? null}
              historyLength={history.length}
              currentTurn={currentTurn}
              isMyTurn={isMyTurn}
              gameEnded={!!winner}
              opponentLeft={opponentLeft}
              onDraw={handleDraw}
            />
            {index === 0 && <div className="vs-divider">VS</div>}
          </div>
        ))}
      </div>

      <HistoryLog history={history} myId={myId} players={players} />

      {/* Winner */}
      {winner && <Winner winner={winner} myId={myId} winnerCard={winnerCard} players={players} />}

      {/* Opponent left */}
      {opponentLeft && !winner && <Disconnect />}

      {/* Toast */}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
