const mongoose = require('mongoose');

const FORMATS = ['Workshop', 'Competition'];

const eventSchema = new mongoose.Schema({
  // Unique, immutable, uppercase English letters and digits only.
  code: {
    type: String, required: true, unique: true, immutable: true, trim: true,
    match: /^[A-Z0-9]+$/
  },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 160 },
  description: { type: String, required: true, trim: true, minlength: 1, maxlength: 3000 },
  format: { type: String, enum: FORMATS, required: true },
  // One entry is a workshop attendee or a competition team. Maximum 26 entries.
  capacity: { type: Number, required: true, min: 1, max: 26 },
  // Whole rupees, PKR 0 to 4,500 per entry.
  entryFee: { type: Number, required: true, min: 0, max: 4500 },
  openingAt: { type: Date, required: true },
  closingAt: { type: Date, required: true },
  status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
  organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  publishedAt: { type: Date, default: null }
}, { timestamps: true });

eventSchema.pre('validate', function validateEvent(next) {
  if (!Number.isInteger(this.capacity)) this.invalidate('capacity', 'Capacity must be a whole number of entries');
  if (!Number.isInteger(this.entryFee)) this.invalidate('entryFee', 'Entry fee must be in whole rupees');
  if (this.openingAt && this.closingAt && !(this.openingAt < this.closingAt)) {
    this.invalidate('closingAt', 'Opening time must be before closing time');
  }
  next();
});

module.exports = mongoose.model('Event', eventSchema);
module.exports.FORMATS = FORMATS;
