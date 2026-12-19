const mongoose = require('mongoose');
const Event = require('../models/Event');
const Entry = require('../models/Entry');
const User = require('../models/User');
const {
  Invoice, Payment, RefundInstallment, AuditLog
} = require('../models/task3');
const registration = require('../services/registrationService');
const t3 = require('../services/task3Service');
const { HttpError } = t3;
const { wrap, clockOf } = require('./programController');

// Backfill invoices for entries confirmed before Task 3 (original
// confirmedAt determines the charge), then return statements for a user.
async function backfillForUser(session, userId, clock) {
  const entries = await Entry.find({
    'roster.user': userId,
    status: { $in: ['confirmed', 'withdrawn'] },
    confirmedAt: { $ne: null }
  }, null, t3.opt(session));
  for (const entry of entries) {
    const existing = await Invoice.findOne({ entry: entry._id }, null, t3.opt(session));
    if (!existing) {
      const event = await Event.findById(entry.event, null, t3.opt(session));
      if (event) await t3.ensureInvoice(session, entry, event, clock);
    }
  }
}

async function statementsForInvoices(session, invoices) {
  const entries = await Entry.find(
    { _id: { $in: invoices.map((i) => i.entry) } }, null, t3.opt(session)).lean();
  const byId = new Map(entries.map((e) => [String(e._id), e]));
  const statements = [];
  for (const invoice of invoices) {
    statements.push(await t3.statementView(session, invoice, byId.get(String(invoice.entry))));
  }
  return statements;
}

const myStatements = wrap(async (req, res) => {
  const { clock } = await clockOf();
  await backfillForUser(null, req.user._id, clock);
  const invoices = await Invoice.find({ 'roster.user': req.user._id })
    .sort({ createdFestivalAt: 1 }).lean();
  res.json({ statements: await statementsForInvoices(null, invoices) });
});

const postPayment = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const reference = String(req.body.reference || '').trim();
  if (!reference) throw new HttpError(422, 'A payment reference is required');
  if (!mongoose.isValidObjectId(req.params.entryId)) throw new HttpError(400, 'Invalid entry identifier');
  const referenceKey = reference.toLowerCase();
  const result = await registration.withTransaction(async (session) => {
    const entry = await Entry.findById(req.params.entryId, null, t3.opt(session));
    if (!entry) throw new HttpError(404, 'Entry not found');
    const payerId = entry.entrant || entry.captain;
    if (String(payerId) !== String(req.user._id)) {
      throw new HttpError(403, 'Only the entrant or the captain recorded at confirmation may pay');
    }
    // Identical retry returns the recorded payment; reuse for a different
    // entry is rejected. References stay unique even after rejection.
    const existing = await Payment.findOne({ referenceKey }, null, t3.opt(session));
    if (existing) {
      if (String(existing.entry) === String(entry._id)
        && String(existing.submittedBy) === String(req.user._id)) {
        return { payment: existing, repeated: true };
      }
      throw new HttpError(409, 'This payment reference has already been used');
    }
    if (entry.status !== 'confirmed') {
      throw new HttpError(409, 'Only a confirmed entry can accept a payment');
    }
    const event = await Event.findById(entry.event, null, t3.opt(session));
    if (event.canceled) throw new HttpError(409, `Event ${event.code} has been canceled`);
    const invoice = await t3.ensureInvoice(session, entry, event, clock);
    // Serialize concurrent submissions for this invoice.
    await Invoice.updateOne({ _id: invoice._id }, { $inc: { __v: 1 } }, t3.opt(session));
    if (invoice.status === 'settled' || invoice.balance === 0) {
      throw new HttpError(409, 'This invoice is settled and cannot accept further payments');
    }
    if (invoice.status === 'void') throw new HttpError(409, 'This invoice is void');
    const pending = await Payment.findOne(
      { invoice: invoice._id, status: 'pending' }, null, t3.opt(session));
    if (pending) {
      throw new HttpError(409, 'A payment submission is already pending for this entry');
    }
    const payment = await Payment.create([{
      invoice: invoice._id, entry: entry._id, eventCode: entry.eventCode,
      reference, referenceKey, amount: invoice.balance, status: 'pending',
      submittedBy: req.user._id, submittedFestivalAt: clock
    }], t3.opt(session)).then((docs) => docs[0]);
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'payment-submitted',
      actor: req.user,
      after: { paymentId: String(payment._id), entryId: String(entry._id), reference, amount: payment.amount }
    });
    return { payment, repeated: false };
  });
  res.status(result.repeated ? 200 : 201).json({
    payment: t3.paymentView(result.payment),
    message: result.repeated ? 'Payment already recorded' : 'Payment submitted for verification'
  });
});

const adminPayments = wrap(async (req, res) => {
  const query = {};
  if (req.query.status) query.status = req.query.status;
  if (req.query.event) query.eventCode = String(req.query.event).toUpperCase();
  const payments = await Payment.find(query)
    .sort({ submittedFestivalAt: 1, createdAt: 1 }).lean();
  res.json({ payments: payments.map(t3.paymentView) });
});

async function decidePayment(req, decision) {
  const { clock } = await clockOf();
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid payment identifier');
  return registration.withTransaction(async (session) => {
    const payment = await Payment.findById(req.params.id, null, t3.opt(session));
    if (!payment) throw new HttpError(404, 'Payment not found');
    if (payment.status === decision) return { payment, repeated: true };
    if (payment.status !== 'pending') {
      throw new HttpError(409, `Payment is ${payment.status} and cannot be ${decision}`);
    }
    const invoice = await Invoice.findById(payment.invoice, null, t3.opt(session));
    const before = {
      paymentStatus: payment.status,
      verifiedAmount: invoice ? invoice.verifiedAmount : null,
      balance: invoice ? invoice.balance : null
    };
    payment.status = decision;
    payment.decidedBy = req.user._id;
    payment.decidedFestivalAt = clock;
    if (decision === 'rejected') {
      const reason = String(req.body.reason || '').trim();
      if (!reason) throw new HttpError(422, 'A rejection reason is required');
      payment.rejectionReason = reason;
    }
    await payment.save(t3.opt(session));
    if (decision === 'verified' && invoice) {
      invoice.verifiedAmount += payment.amount;
      invoice.balance = Math.max(0, invoice.balance - payment.amount);
      invoice.status = invoice.balance === 0 ? 'settled' : 'outstanding';
      await invoice.save(t3.opt(session));
    }
    await t3.audit(session, clock, {
      event: invoice ? invoice.event : null, eventCode: payment.eventCode,
      action: decision === 'verified' ? 'payment-verified' : 'payment-rejected',
      actor: req.user, before,
      after: {
        paymentId: String(payment._id), paymentStatus: decision,
        amount: payment.amount, reference: payment.reference,
        verifiedAmount: invoice ? invoice.verifiedAmount : null,
        balance: invoice ? invoice.balance : null,
        rejectionReason: payment.rejectionReason
      }
    });
    await t3.notify(session, clock, [payment.submittedBy], {
      type: decision === 'verified' ? 'payment-verified' : 'payment-rejected',
      message: decision === 'verified'
        ? `Your payment for ${payment.eventCode} (PKR ${payment.amount}) is verified.`
        : `Your payment for ${payment.eventCode} was rejected: ${payment.rejectionReason}. Submit a fresh reference to retry.`,
      eventCode: payment.eventCode, entry: payment.entry
    });
    return { payment, repeated: false };
  });
}

const verifyPayment = wrap(async (req, res) => {
  const result = await decidePayment(req, 'verified');
  res.json({
    payment: t3.paymentView(result.payment),
    message: result.repeated ? 'Payment already verified; no further effect' : 'Payment verified'
  });
});
const rejectPayment = wrap(async (req, res) => {
  const result = await decidePayment(req, 'rejected');
  res.json({
    payment: t3.paymentView(result.payment),
    message: result.repeated ? 'Payment already rejected; no further effect' : 'Payment rejected'
  });
});

const postRefund = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const transactionId = String(req.body.transactionId || '').trim();
  if (!transactionId) throw new HttpError(422, 'A transaction ID is required');
  if (!Number.isInteger(req.body.amount) || req.body.amount <= 0) {
    throw new HttpError(422, 'Refund amount must be a positive whole number of rupees');
  }
  if (!mongoose.isValidObjectId(req.params.invoiceId)) throw new HttpError(400, 'Invalid invoice identifier');
  const transactionKey = transactionId.toLowerCase();
  const result = await registration.withTransaction(async (session) => {
    const invoice = await Invoice.findById(req.params.invoiceId, null, t3.opt(session));
    if (!invoice) throw new HttpError(404, 'Invoice not found');
    const existing = await RefundInstallment.findOne({ transactionKey }, null, t3.opt(session));
    if (existing) {
      if (String(existing.invoice) === String(invoice._id)
        && existing.amount === req.body.amount) {
        return { installment: existing, invoice, repeated: true };
      }
      throw new HttpError(409, 'This transaction ID has already been used for a different operation');
    }
    const due = t3.refundDueOf(invoice);
    if (req.body.amount > due) {
      throw new HttpError(409, `Refund installment exceeds the unpaid entitlement (PKR ${due} due)`);
    }
    const installment = await RefundInstallment.create([{
      invoice: invoice._id, entry: invoice.entry, eventCode: invoice.eventCode,
      transactionId, transactionKey, amount: req.body.amount,
      createdBy: req.user._id, createdFestivalAt: clock
    }], t3.opt(session)).then((docs) => docs[0]);
    const before = { refundsPaid: invoice.refundsPaid, refundDue: due };
    invoice.refundsPaid += req.body.amount;
    await invoice.save(t3.opt(session));
    await t3.audit(session, clock, {
      event: invoice.event, eventCode: invoice.eventCode, action: 'refund-installment',
      actor: req.user, before,
      after: {
        transactionId, amount: req.body.amount,
        refundsPaid: invoice.refundsPaid, refundDue: t3.refundDueOf(invoice),
        entryId: String(invoice.entry)
      }
    });
    await t3.notify(session, clock, [invoice.payer], {
      type: 'refund-installment',
      message: `A refund installment of PKR ${req.body.amount} for ${invoice.eventCode} has been recorded (transaction ${transactionId}).`,
      eventCode: invoice.eventCode, entry: invoice.entry
    });
    return { installment, invoice, repeated: false };
  });
  res.status(result.repeated ? 200 : 201).json({
    installment: t3.installmentView(result.installment),
    refundDue: t3.refundDueOf(result.invoice),
    message: result.repeated ? 'Refund installment already recorded' : 'Refund installment recorded'
  });
});

const adminStatement = wrap(async (req, res) => {
  const { clock } = await clockOf();
  let invoices = [];
  if (req.query.entryId) {
    if (!mongoose.isValidObjectId(req.query.entryId)) throw new HttpError(400, 'Invalid entry identifier');
    const entry = await Entry.findById(req.query.entryId);
    if (!entry) throw new HttpError(404, 'Entry not found');
    let invoice = await Invoice.findOne({ entry: entry._id });
    if (!invoice && entry.confirmedAt) {
      const event = await Event.findById(entry.event);
      if (event) invoice = await t3.ensureInvoice(null, entry, event, clock);
    }
    if (invoice) invoices = [invoice];
  } else if (req.query.reference) {
    const payment = await Payment.findOne({
      referenceKey: String(req.query.reference).trim().toLowerCase()
    });
    if (!payment) throw new HttpError(404, 'No payment with that reference');
    const invoice = await Invoice.findById(payment.invoice);
    if (invoice) invoices = [invoice];
  } else {
    throw new HttpError(422, 'Provide entryId or reference');
  }
  const statements = await statementsForInvoices(null, invoices);
  res.json({ statements, statement: statements[0] || null });
});

const adminReports = wrap(async (req, res) => {
  const eventQuery = {};
  if (req.query.event) eventQuery.code = String(req.query.event).toUpperCase();
  if (req.query.organizer) {
    const organizer = mongoose.isValidObjectId(req.query.organizer)
      ? await User.findById(req.query.organizer).lean()
      : await User.findOne({ email: String(req.query.organizer).trim().toLowerCase() }).lean();
    if (!organizer) throw new HttpError(404, 'Organizer not found');
    eventQuery.organizer = organizer._id;
  }
  const events = await Event.find(eventQuery).lean();
  const eventIds = events.map((e) => e._id);
  const entries = await Entry.find({ event: { $in: eventIds } }).lean();
  const entryCountsByStatus = { confirmed: 0, waiting: 0, withdrawn: 0, expired: 0 };
  for (const entry of entries) {
    entryCountsByStatus[entry.status] = (entryCountsByStatus[entry.status] || 0) + 1;
  }
  const invoices = await Invoice.find({ event: { $in: eventIds } })
    .sort({ eventCode: 1, createdFestivalAt: 1 }).lean();
  const verifiedPayments = await Payment.find({
    invoice: { $in: invoices.map((i) => i._id) }, status: 'verified'
  }).lean();
  const verifiedReceipts = verifiedPayments.reduce((sum, p) => sum + p.amount, 0);
  const refundsPaid = invoices.reduce((sum, i) => sum + i.refundsPaid, 0);
  const refundsOutstanding = invoices.reduce((sum, i) => sum + t3.refundDueOf(i), 0);
  const statements = await statementsForInvoices(null, invoices);
  res.json({
    entryCountsByStatus,
    verifiedReceipts,
    refundsPaid,
    refundsOutstanding,
    netCashRetained: verifiedReceipts - refundsPaid,
    invoices: statements
  });
});

const adminAudit = wrap(async (req, res) => {
  const query = {};
  if (req.query.event) query.eventCode = String(req.query.event).toUpperCase();
  if (req.query.action) query.action = req.query.action;
  const logs = await AuditLog.find(query)
    .sort({ festivalAt: 1, createdAt: 1 }).limit(1000).lean();
  res.json({
    audit: logs.map((l) => ({
      id: l._id, eventCode: l.eventCode, action: l.action,
      actor: l.actor, actorName: l.actor ? l.actorName : 'System',
      festivalAt: l.festivalAt, before: l.before, after: l.after
    }))
  });
});

module.exports = {
  myStatements, postPayment, adminPayments, verifyPayment, rejectPayment,
  postRefund, adminStatement, adminReports, adminAudit
};
