const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', required: true, index: true },
  teamName: String,
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  eventCode: { type: String, required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: ['pending', 'accepted', 'declined', 'revoked', 'expired'], default: 'pending', index: true },
  createdAtFestival: { type: Date, required: true },
  respondedAtFestival: { type: Date, default: null }
}, { timestamps: true });
schema.index({ team: 1, recipient: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });
module.exports = mongoose.model('Invitation', schema);
