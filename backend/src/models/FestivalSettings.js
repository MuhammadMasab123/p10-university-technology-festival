const mongoose = require('mongoose');

const festivalSettingsSchema = new mongoose.Schema({
  singletonKey: { type: String, default: 'P10', unique: true },
  profileId: { type: String, default: 'P10', immutable: true },
  festivalTitle: { type: String, default: 'University Technology Festival', trim: true },
  // First of the three consecutive festival calendar days, as a YYYY-MM-DD
  // calendar date in Asia/Karachi.
  firstDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  // Stored festival clock. It advances only when the administrator selects a
  // later date and time (after the initial clock is set).
  clock: { type: Date, required: true },
  clockInitialized: { type: Boolean, default: false },
  // Set permanently on the first publication; festival dates then lock.
  datesLocked: { type: Boolean, default: false },
  timezone: { type: String, default: 'Asia/Karachi', immutable: true },
  currency: { type: String, default: 'PKR', immutable: true }
}, { timestamps: true });

module.exports = mongoose.model('FestivalSettings', festivalSettingsSchema);
