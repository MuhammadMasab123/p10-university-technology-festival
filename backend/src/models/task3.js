const mongoose = require('mongoose');
const { Schema } = mongoose;
const oid = (ref) => ({ type: Schema.Types.ObjectId, ref, default: null });

const venueSchema = new Schema({
  code: { type: String, required: true, unique: true, trim: true, uppercase: true, match: /^[A-Z0-9]+$/ },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 160 },
  seats: { type: Number, required: true, min: 1 },
  // Internal: touched on every allocation to this venue so concurrent
  // allocation transactions write-conflict and serialize.
  allocSeq: { type: Number, default: 0 }
}, { timestamps: true });
venueSchema.pre('validate', function (next) {
  if (!Number.isInteger(this.seats) || this.seats <= 0) {
    this.invalidate('seats', 'Seats must be a positive whole number');
  }
  next();
});
const Venue = mongoose.model('Venue', venueSchema);

const rosterSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  name: String, email: String, academicDivision: String
}, { _id: false });

const invoiceSchema = new Schema({
  entry: { type: Schema.Types.ObjectId, ref: 'Entry', required: true, unique: true },
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  eventCode: { type: String, required: true, index: true },
  payer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  roster: [rosterSchema],
  originalFee: { type: Number, required: true },
  discountPercent: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  charge: { type: Number, required: true },
  verifiedAmount: { type: Number, default: 0 },
  balance: { type: Number, default: 0 },
  refundEntitlement: { type: Number, default: 0 },
  refundsPaid: { type: Number, default: 0 },
  status: { type: String, enum: ['settled', 'outstanding', 'void'], required: true },
  createdFestivalAt: { type: Date, required: true }
}, { timestamps: true });
const Invoice = mongoose.model('Invoice', invoiceSchema);

const paymentSchema = new Schema({
  invoice: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
  entry: { type: Schema.Types.ObjectId, ref: 'Entry', required: true, index: true },
  eventCode: { type: String, required: true, index: true },
  reference: { type: String, required: true, trim: true },
  // Trimmed, lowercased; unique across the festival even after rejection.
  referenceKey: { type: String, required: true, unique: true },
  amount: { type: Number, required: true },
  status: { type: String, enum: ['pending', 'verified', 'rejected', 'void'], default: 'pending', index: true },
  submittedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  submittedFestivalAt: { type: Date, required: true },
  decidedBy: oid('User'),
  decidedFestivalAt: { type: Date, default: null },
  rejectionReason: { type: String, default: null },
  verifiedBeforeCancellation: { type: Boolean, default: null },
  awaitingAtCancellation: { type: Boolean, default: false }
}, { timestamps: true });
const Payment = mongoose.model('Payment', paymentSchema);

const refundSchema = new Schema({
  invoice: { type: Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
  entry: { type: Schema.Types.ObjectId, ref: 'Entry', required: true, index: true },
  eventCode: { type: String, required: true, index: true },
  transactionId: { type: String, required: true, trim: true },
  transactionKey: { type: String, required: true, unique: true },
  amount: { type: Number, required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  createdFestivalAt: { type: Date, required: true }
}, { timestamps: true });
const RefundInstallment = mongoose.model('RefundInstallment', refundSchema);

const attendanceSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  entry: { type: Schema.Types.ObjectId, ref: 'Entry', required: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['present', 'absent', null], default: null }
}, { timestamps: true });
attendanceSchema.index({ event: 1, entry: 1, user: 1 }, { unique: true });
const Attendance = mongoose.model('Attendance', attendanceSchema);

const scoreFields = {
  design: { type: Number, default: null },
  execution: { type: Number, default: null },
  impact: { type: Number, default: null }
};
const evaluationSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  entry: { type: Schema.Types.ObjectId, ref: 'Entry', required: true, index: true },
  judge: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: ['draft', 'submitted'], default: 'draft' },
  ...scoreFields,
  // Unfinished revision of a submitted score; never replaces it.
  draftScores: { type: new Schema(scoreFields, { _id: false }), default: null },
  versions: [new Schema({
    design: Number, execution: Number, impact: Number,
    author: { type: Schema.Types.ObjectId, ref: 'User' },
    festivalAt: Date
  }, { _id: false })]
}, { timestamps: true });
evaluationSchema.index({ event: 1, entry: 1, judge: 1 }, { unique: true });
const Evaluation = mongoose.model('Evaluation', evaluationSchema);

const publicationSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  eventCode: { type: String, required: true, index: true },
  version: { type: Number, required: true },
  rankings: [new Schema({
    entry: { type: Schema.Types.ObjectId, ref: 'Entry' },
    teamName: String, rank: Number, total: Number,
    designAvg: Number, executionAvg: Number, impactAvg: Number,
    sequence: Number
  }, { _id: false })],
  publishedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  publishedFestivalAt: { type: Date, required: true },
  appealDeadline: { type: Date, required: true },
  adjustments: [new Schema({
    entry: { type: Schema.Types.ObjectId, ref: 'Entry' },
    criterion: { type: String, enum: ['design', 'execution', 'impact'] },
    certifiedScore: Number
  }, { _id: false })]
}, { timestamps: true });
publicationSchema.index({ event: 1, version: 1 }, { unique: true });
const Publication = mongoose.model('Publication', publicationSchema);

const appealSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
  eventCode: { type: String, required: true, index: true },
  entry: { type: Schema.Types.ObjectId, ref: 'Entry', required: true, index: true },
  teamName: { type: String, default: null },
  appellant: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  criterion: { type: String, enum: ['design', 'execution', 'impact'], required: true },
  grounds: { type: String, required: true, trim: true, minlength: 1, maxlength: 3000 },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending', index: true },
  submittedFestivalAt: { type: Date, required: true },
  rankingVersionAtSubmission: { type: Number, required: true },
  rulingReason: { type: String, default: null },
  certifiedScore: { type: Number, default: null },
  ruledBy: oid('User'),
  ruledFestivalAt: { type: Date, default: null }
}, { timestamps: true });
// One appeal per team per competition.
appealSchema.index({ event: 1, entry: 1 }, { unique: true });
const Appeal = mongoose.model('Appeal', appealSchema);

const auditSchema = new Schema({
  event: { type: Schema.Types.ObjectId, ref: 'Event', default: null, index: true },
  eventCode: { type: String, default: null, index: true },
  action: { type: String, required: true, index: true },
  actor: oid('User'), // null = System
  actorName: { type: String, default: 'System' },
  festivalAt: { type: Date, required: true },
  before: { type: Schema.Types.Mixed, default: null },
  after: { type: Schema.Types.Mixed, default: null }
}, { timestamps: true });
const AuditLog = mongoose.model('AuditLog', auditSchema);

module.exports = {
  Venue, Invoice, Payment, RefundInstallment, Attendance,
  Evaluation, Publication, Appeal, AuditLog
};
