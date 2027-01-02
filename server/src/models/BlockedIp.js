import mongoose from 'mongoose';

const blockedIpSchema = new mongoose.Schema(
  {
    ip: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    reason: {
      type: String,
      default: 'Blocked by SOC analyst',
    },
    blockedBy: {
      type: String,
      required: true,
    },
    blockedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

const BlockedIp = mongoose.model('BlockedIp', blockedIpSchema);

export default BlockedIp;
