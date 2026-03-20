import mongoose from 'mongoose';

const gameSchema = new mongoose.Schema(
  {
    roomId: String,
    players: [String],
    winner: String,
    moves: [
      {
        player: String,
        card: {
          suit: String,
          value: String,
        },
      },
    ],
    occurrences: String,
  },
  {
    timestamps: true,
  },
);

export const GameModel = mongoose.model('Game', gameSchema);
