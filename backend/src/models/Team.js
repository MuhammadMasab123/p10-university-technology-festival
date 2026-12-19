const mongoose = require('mongoose');
const teamSchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  eventCode: { type: String, required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 80 },
  captain: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  locked: { type: Boolean, default: false },
  activeEntry: { type: mongoose.Schema.Types.ObjectId, ref: 'Entry', default: null }
}, { timestamps: true });
module.exports = mongoose.model('Team', teamSchema);
