const mongoose = require('mongoose');
const rosterSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: String, email: String, academicDivision: String
}, { _id: false });
const entrySchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  eventCode: { type: String, required: true, index: true },
  format: { type: String, enum: ['Workshop', 'Competition'], required: true },
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  teamName: { type: String, default: null },
  entrant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  captain: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  roster: [rosterSchema],
  division: { type: String, enum: ['A', 'B', 'C'], required: true },
  status: { type: String, enum: ['confirmed', 'waiting', 'withdrawn', 'expired'], required: true, index: true },
  sequence: { type: Number, required: true },
  submittedAt: { type: Date, required: true },
  confirmedAt: { type: Date, default: null },
  withdrawnAt: { type: Date, default: null },
  withdrawalReason: { type: String, default: null },
  withdrawnBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  idempotencyKey: { type: String, default: null }
}, { timestamps: true });
entrySchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
module.exports = mongoose.model('Entry', entrySchema);
