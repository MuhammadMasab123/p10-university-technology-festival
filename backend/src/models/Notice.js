const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true },
  message: { type: String, required: true },
  eventCode: { type: String, default: null },
  entry: { type: mongoose.Schema.Types.ObjectId, ref: 'Entry', default: null },
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team', default: null },
  teamName: { type: String, default: null },
  read: { type: Boolean, default: false },
  createdAtFestival: { type: Date, required: true }
}, { timestamps: true });
module.exports = mongoose.model('Notice', schema);
