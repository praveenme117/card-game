import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema({
  socketId: String,
  gamesPlayed: {
    type: Number,
    default: 0,
  },
  wins: {
    type: Number,
    default: 0,
  },
});

export const PlayerModel = mongoose.model('Player', playerSchema);
