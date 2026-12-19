const Event = require('../models/Event');
const Entry = require('../models/Entry');
const Notice = require('../models/Notice');
const {
  Venue, Invoice, Payment, RefundInstallment, Attendance, Evaluation, AuditLog
} = require('../models/task3');
const {
  invoiceCharge, overlaps, qualification, requiredPresent, computeRankings,
  display2, refundAmount
} = require('../utils/task3Rules');

const opt = (session) => (session ? { session } : {});

class HttpError extends Error {
  constructor(status, message, extra) {
    super(message); this.status = status; this.extra = extra || null;
  }
}

async function notify(session, clock, recipients, { type, message, eventCode, entry, team, teamName }) {
  const unique = [...new Set((recipients || []).map(String))];
  if (!unique.length) return;
  await Notice.insertMany(unique.map((recipient) => ({
    recipient, type, message, eventCode: eventCode || null,
    entry: entry || null, team: team || null, teamName: teamName || null,
    createdAtFestival: clock
  })), opt(session));
}

async function audit(session, clock, { event, eventCode, action, actor, before, after }) {
  await AuditLog.create([{
    event: event || null,
    eventCode: eventCode || null,
    action,
    actor: actor ? actor._id : null,
    actorName: actor ? actor.name : 'System',
    festivalAt: clock,
    before: before === undefined ? null : before,
    after: after === undefined ? null : after
  }], opt(session));
}

// ---- schedule helpers (tolerate pre-Task-3 documents missing new fields) ----
const isScheduled = (e) => Boolean(e && e.festivalDay && e.venueCode && !e.canceled);
const scheduleOf = (e, venueName) => (isScheduled(e) ? {
  venueCode: e.venueCode,
  venueName: venueName || null,
  festivalDay: e.festivalDay,
  sessionStartMin: e.sessionStartMin,
  sessionEndMin: e.sessionEndMin,
  version: e.scheduleVersion || 0
} : null);
const venueView = (v) => ({ id: v._id, code: v.code, name: v.name, seats: v.seats });

// Confirmed entries of other scheduled events overlapping `event`'s (or a
// candidate) session that share a roster member with rosterIds.
// Returns [{userId, name, eventCode}] — name is this event's own member.
async function participantConflicts(session, event, day, startMin, endMin, rosterIds, excludeEntryId) {
  if (!day) return [];
  const ids = rosterIds.map(String);
  const others = await Entry.find({
    status: 'confirmed', event: { $ne: event._id }, 'roster.user': { $in: ids }
  }, null, opt(session)).lean();
  const relevant = others.filter((e) => !excludeEntryId || String(e._id) !== String(excludeEntryId));
  if (!relevant.length) return [];
  const events = await Event.find(
    { _id: { $in: [...new Set(relevant.map((e) => String(e.event)))] } }, null, opt(session)).lean();
  const byId = new Map(events.map((e) => [String(e._id), e]));
  const conflicts = [];
  for (const entry of relevant) {
    const other = byId.get(String(entry.event));
    if (!other || !isScheduled(other) || other.festivalDay !== day) continue;
    if (!overlaps(startMin, endMin, other.sessionStartMin, other.sessionEndMin)) continue;
    for (const m of entry.roster) {
      if (ids.includes(String(m.user))) {
        conflicts.push({ userId: String(m.user), name: m.name, eventCode: other.code });
      }
    }
  }
  return conflicts;
}

async function hasScheduleConflict(session, event, rosterIds, excludeEntryId) {
  if (!isScheduled(event)) return [];
  return participantConflicts(session, event, event.festivalDay,
    event.sessionStartMin, event.sessionEndMin, rosterIds, excludeEntryId);
}

// ---- invoices ----
// One invoice per confirmed entry, created at confirmation (or backfilled
// from the original confirmedAt for entries confirmed before Task 3).
async function ensureInvoice(session, entry, event, clock) {
  const existing = await Invoice.findOne({ entry: entry._id }, null, opt(session));
  if (existing) return existing;
  const confirmedAt = entry.confirmedAt || clock;
  const amounts = invoiceCharge(event.entryFee, confirmedAt, event.openingAt, event.closingAt);
  const invoice = new Invoice({
    entry: entry._id,
    event: event._id,
    eventCode: event.code,
    payer: entry.entrant || entry.captain,
    roster: entry.roster.map((m) => ({
      user: m.user, name: m.name, email: m.email, academicDivision: m.academicDivision
    })),
    ...amounts,
    verifiedAmount: 0,
    balance: amounts.charge,
    refundEntitlement: 0,
    refundsPaid: 0,
    status: amounts.charge === 0 ? 'settled' : 'outstanding',
    createdFestivalAt: confirmedAt
  });
  // Backfill for an entry already withdrawn before Task 3: balance is void.
  if (entry.status === 'withdrawn') {
    invoice.balance = 0;
    invoice.status = 'void';
  }
  if (event.canceled) {
    invoice.balance = 0;
    invoice.status = 'void';
    invoice.refundEntitlement = invoice.verifiedAmount;
  }
  try {
    await invoice.save(opt(session));
    return invoice;
  } catch (error) {
    if (error.code === 11000 && !session) {
      return Invoice.findOne({ entry: entry._id });
    }
    throw error;
  }
}

const refundDueOf = (invoice) => Math.max(0, invoice.refundEntitlement - invoice.refundsPaid);
const paymentView = (p) => ({
  id: p._id, invoiceId: p.invoice, entryId: p.entry, eventCode: p.eventCode,
  reference: p.reference, amount: p.amount, status: p.status,
  submittedBy: p.submittedBy, submittedFestivalAt: p.submittedFestivalAt,
  decidedBy: p.decidedBy, decidedFestivalAt: p.decidedFestivalAt,
  rejectionReason: p.rejectionReason,
  verifiedBeforeCancellation: p.verifiedBeforeCancellation,
  awaitingAtCancellation: p.awaitingAtCancellation
});
const installmentView = (r) => ({
  id: r._id, invoiceId: r.invoice, entryId: r.entry, eventCode: r.eventCode,
  transactionId: r.transactionId, amount: r.amount,
  createdBy: r.createdBy, createdFestivalAt: r.createdFestivalAt
});

async function statementView(session, invoice, entry) {
  const payments = await Payment.find({ invoice: invoice._id }, null, opt(session))
    .sort({ submittedFestivalAt: 1, createdAt: 1 }).lean();
  const installments = await RefundInstallment.find({ invoice: invoice._id }, null, opt(session))
    .sort({ createdFestivalAt: 1, createdAt: 1 }).lean();
  return {
    invoiceId: invoice._id,
    entryId: invoice.entry,
    eventCode: invoice.eventCode,
    teamName: entry ? entry.teamName : null,
    payer: invoice.payer,
    roster: invoice.roster,
    originalFee: invoice.originalFee,
    discountPercent: invoice.discountPercent,
    discountAmount: invoice.discountAmount,
    charge: invoice.charge,
    verifiedAmount: invoice.verifiedAmount,
    balance: invoice.balance,
    refundEntitlement: invoice.refundEntitlement,
    refundsPaid: invoice.refundsPaid,
    refundDue: refundDueOf(invoice),
    status: invoice.status,
    createdFestivalAt: invoice.createdFestivalAt,
    payments: payments.map(paymentView),
    installments: installments.map(installmentView)
  };
}

// Withdrawal/cancellation money effects on an invoice: void the outstanding
// balance and any pending payment, set the refund entitlement (replacing).
async function voidInvoice(session, clock, invoice, entitlementPercent, actor, action) {
  const before = {
    status: invoice.status, balance: invoice.balance,
    refundEntitlement: invoice.refundEntitlement, verifiedAmount: invoice.verifiedAmount
  };
  await Payment.updateMany(
    { invoice: invoice._id, status: 'pending' },
    { status: 'void', decidedBy: actor ? actor._id : null, decidedFestivalAt: clock },
    opt(session));
  invoice.refundEntitlement = refundAmount(invoice.verifiedAmount, entitlementPercent);
  invoice.balance = 0;
  invoice.status = 'void';
  await invoice.save(opt(session));
  await audit(session, clock, {
    event: invoice.event, eventCode: invoice.eventCode,
    action: action || 'invoice-voided', actor,
    before,
    after: {
      status: invoice.status, balance: 0,
      refundEntitlement: invoice.refundEntitlement,
      refundDue: refundDueOf(invoice), entryId: String(invoice.entry)
    }
  });
  return invoice;
}

// ---- attendance / qualification ----
async function attendanceMap(session, eventId) {
  const records = await Attendance.find({ event: eventId }, null, opt(session)).lean();
  const map = new Map();
  for (const r of records) map.set(`${r.entry}:${r.user}`, r.status);
  return map;
}

function qualificationOf(entry, attMap) {
  const present = entry.roster.filter(
    (m) => attMap.get(`${entry._id}:${m.user}`) === 'present');
  const captainPresent = attMap.get(`${entry._id}:${entry.captain}`) === 'present';
  const qualified = qualification(entry.roster.length, present.length, captainPresent);
  let exclusionReason = null;
  if (!qualified) {
    exclusionReason = !captainPresent
      ? 'Captain was not present'
      : `Only ${present.length} of ${entry.roster.length} roster members present; `
        + `${requiredPresent(entry.roster.length)} required (75%)`;
  }
  return { qualified, exclusionReason, presentCount: present.length, captainPresent };
}

// Rankings from current submitted evaluations of qualified teams, with
// appeal adjustments replacing a criterion average.
async function buildRankings(session, event, qualifiedEntries, adjustments) {
  const evaluations = await Evaluation.find(
    { event: event._id, status: 'submitted' }, null, opt(session)).lean();
  const adj = new Map((adjustments || []).map(
    (a) => [`${a.entry}:${a.criterion}`, a.certifiedScore]));
  const teams = qualifiedEntries.map((entry) => {
    const mine = evaluations.filter((e) => String(e.entry) === String(entry._id));
    const avg = (field) => {
      const key = `${entry._id}:${field}`;
      if (adj.has(key)) return adj.get(key);
      return mine.reduce((sum, e) => sum + e[field], 0) / mine.length;
    };
    return {
      entry: entry._id, teamName: entry.teamName, sequence: entry.sequence,
      designAvg: avg('design'), executionAvg: avg('execution'), impactAvg: avg('impact')
    };
  });
  return computeRankings(teams);
}

function rankingView(r) {
  return {
    entryId: r.entry, entry: r.entry, teamName: r.teamName, rank: r.rank,
    total: r.total, designAvg: r.designAvg, executionAvg: r.executionAvg,
    impactAvg: r.impactAvg, sequence: r.sequence,
    totalDisplay: display2(r.total),
    designDisplay: display2(r.designAvg),
    executionDisplay: display2(r.executionAvg),
    impactDisplay: display2(r.impactAvg)
  };
}

module.exports = {
  opt, HttpError, notify, audit,
  isScheduled, scheduleOf, venueView,
  participantConflicts, hasScheduleConflict,
  ensureInvoice, refundDueOf, paymentView, installmentView, statementView,
  voidInvoice, attendanceMap, qualificationOf, buildRankings, rankingView,
  Venue
};
