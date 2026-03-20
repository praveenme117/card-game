"use client";

import Game from "@/components/Game";
import Join from "@/components/Join";
import { useState } from "react";

export default function Home() {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [initialPlayers, setInitialPlayers] = useState<string[]>([]);

  const handleJoin = (room: string, players: string[]) => {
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
