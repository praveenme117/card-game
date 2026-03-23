"use client";

import Game from "@/components/Game";
import Join from "@/components/Join";
import { useState } from "react";
import { PlayerType } from "@/types/game";

export default function Home() {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [initialPlayers, setInitialPlayers] = useState<PlayerType[]>([]);

  const handleJoin = (room: string, players: PlayerType[]) => {
    setInitialPlayers(players);
    setRoomId(room);
  };

  return (
    <div>
      {!roomId ? (
        <Join onJoin={handleJoin} />
      ) : (
        <Game roomId={roomId} initialPlayers={initialPlayers} />
      )}
    </div>
  );
}
