import mongoose from 'mongoose';

const socAlertSchema = new mongoose.Schema(
  {
    alertId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    sourceIp: {
      type: String,
      required: true,
      index: true,
    },
    targetUser: {
      type: String,
      required: true,
      index: true,
    },
    targetAsset: {
      type: String,
      required: true,
    },
    attackType: {
      type: String,
      enum: ['Phishing', 'SQLi', 'XSS', 'DDoS', 'BruteForce'],
      required: true,
    },
    mitreId: {
      type: String,
      required: true,
    },
    mitreTactic: {
      type: String,
      required: true,
    },
    severity: {
      type: String,
      enum: ['Critical', 'High', 'Medium', 'Low'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['Open', 'Investigating', 'Resolved'],
      default: 'Open',
      index: true,
    },
    assignedTo: {
      type: String,
      default: 'Unassigned',
    },
    summary: {
      type: String,
      required: true,
    },
    ipBlocked: {
      type: Boolean,
      default: false,
    },
    occurredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

const SocAlert = mongoose.model('SocAlert', socAlertSchema);

export default SocAlert;
