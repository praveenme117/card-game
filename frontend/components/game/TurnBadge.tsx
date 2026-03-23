"use client";

import { useEffect, useState } from "react";

export default function TurnBadge({
  isMe,
  timeLeftInitial,
}: {
  isMe: boolean;
  timeLeftInitial: number;
}) {
  const [timeLeft, setTimeLeft] = useState(timeLeftInitial);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="turn-badge">
      ● {isMe ? "Your Turn" : "Opponent's Turn"} ({timeLeft}s)
    </div>
  );
}
