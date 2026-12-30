import mongoose from 'mongoose';

const activeGameSessionSchema = new mongoose.Schema(
  {
    matchCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
    },
    mode: {
      type: String,
      enum: ['solo', 'zen', 'squad'],
      required: true,
    },
    status: {
      type: String,
      required: true,
    },
    state: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
  },
  {
    timestamps: true,
  }
);

const ActiveGameSession = mongoose.model('ActiveGameSession', activeGameSessionSchema);

export default ActiveGameSession;
