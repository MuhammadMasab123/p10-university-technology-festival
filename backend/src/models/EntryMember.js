const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  entry: { type: mongoose.Schema.Types.ObjectId, ref: 'Entry', required: true },
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  active: { type: Boolean, default: true }
}, { timestamps: true });
// Nobody may appear in two active entries for the same event.
schema.index({ event: 1, user: 1 }, { unique: true, partialFilterExpression: { active: true } });
module.exports = mongoose.model('EntryMember', schema);
