const mongoose = require('mongoose');
const Event = require('../models/Event');
const Entry = require('../models/Entry');
const EntryMember = require('../models/EntryMember');
const Team = require('../models/Team');
const Invitation = require('../models/Invitation');
const User = require('../models/User');
const {
  Venue, Invoice, Payment, Attendance, Evaluation, Publication, Appeal
} = require('../models/task3');
const { getSettings } = require('../utils/festivalClock');
const { festivalDates, deriveState } = require('../utils/festivalRules');
const {
  venueSeatsNeeded, validSession, overlaps, display2
} = require('../utils/task3Rules');
const registration = require('../services/registrationService');
const t3 = require('../services/task3Service');
const { HttpError } = t3;

const clockOf = async () => {
  const settings = await getSettings();
  return { settings, clock: new Date(settings.clock) };
};

function fail(res, error) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ message: error.message, ...(error.extra || {}) });
  }
  throw error;
}
const wrap = (fn) => async (req, res, next) => {
  try { await fn(req, res); } catch (error) {
    try { fail(res, error); } catch (e) { next(e); }
  }
};

async function loadEvent(session, code) {
  const event = await Event.findOne({ code: String(code).toUpperCase() }, null, t3.opt(session));
  if (!event) throw new HttpError(404, `Event ${code} not found`);
  return event;
}
function requireOwner(event, user) {
  if (String(event.organizer) !== String(user._id)) {
    throw new HttpError(403, `Only the owner may manage event ${event.code}`);
  }
}
async function judgesView(session, event) {
  const ids = event.judges || [];
  if (!ids.length) return [];
  const users = await User.find({ _id: { $in: ids } }, null, t3.opt(session)).lean();
  const byId = new Map(users.map((u) => [String(u._id), u]));
  return ids.map((id) => {
    const u = byId.get(String(id));
    return u ? { id: u._id, name: u.name, email: u.email } : { id, name: null, email: null };
  });
}
async function allocationView(session, event) {
  let venueName = null;
  if (event.venueCode) {
    const venue = await Venue.findOne({ code: event.venueCode }, null, t3.opt(session)).lean();
    venueName = venue ? venue.name : null;
  }
  return {
    eventCode: event.code,
    schedule: t3.scheduleOf(event, venueName),
    version: event.scheduleVersion || 0,
    judges: await judgesView(session, event),
    attendanceStatus: event.attendanceStatus || 'none',
    canceled: Boolean(event.canceled)
  };
}

// ---------- public program & venues ----------
const getProgram = wrap(async (req, res) => {
  const { settings, clock } = await clockOf();
  const venues = await Venue.find({}).sort({ code: 1 }).lean();
  const venueName = new Map(venues.map((v) => [v.code, v.name]));
  let events = await Event.find({ status: 'published' })
    .populate('organizer', 'name').lean();
  const occ = await registration.occupancy(null, events.map((e) => e._id));
  events = events.map((e) => {
    const schedule = t3.scheduleOf(e, venueName.get(e.venueCode));
    return {
      ...registration.attachOccupancy({ ...e, state: deriveState(e, clock) }, occ),
      schedule,
      unscheduled: !schedule && !e.canceled,
      canceled: Boolean(e.canceled)
    };
  });
  // Day/venue filters select the active schedule; canceled and unscheduled
  // events appear in the unfiltered program with their flags.
  if (req.query.day) events = events.filter((e) => e.schedule && e.schedule.festivalDay === req.query.day);
  if (req.query.venue) {
    const code = String(req.query.venue).toUpperCase();
    events = events.filter((e) => e.schedule && e.schedule.venueCode === code);
  }
  events.sort((a, b) => {
    const ka = a.schedule ? `${a.schedule.festivalDay} ${String(a.schedule.sessionStartMin).padStart(4, '0')}` : '9999';
    const kb = b.schedule ? `${b.schedule.festivalDay} ${String(b.schedule.sessionStartMin).padStart(4, '0')}` : '9999';
    return ka < kb ? -1 : ka > kb ? 1 : (a.code < b.code ? -1 : 1);
  });
  res.json({
    settings: { festivalDates: festivalDates(settings.firstDate), clock: settings.clock },
    venues: venues.map(t3.venueView),
    events
  });
});

const listVenues = wrap(async (req, res) => {
  const venues = await Venue.find({}).sort({ code: 1 }).lean();
  res.json({ venues: venues.map(t3.venueView) });
});

function validateVenueBody(body, partial) {
  const out = {};
  if (!partial || body.name !== undefined) {
    if (!body.name || !String(body.name).trim()) throw new HttpError(422, 'Venue name is required');
    out.name = String(body.name).trim();
  }
  if (!partial || body.seats !== undefined) {
    if (!Number.isInteger(body.seats) || body.seats <= 0) {
      throw new HttpError(422, 'Seats must be a positive whole number');
    }
    out.seats = body.seats;
  }
  return out;
}

const createVenue = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const code = String(req.body.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]+$/.test(code)) {
    throw new HttpError(422, 'Venue code must be uppercase letters and digits');
  }
  const fields = validateVenueBody(req.body, false);
  if (await Venue.findOne({ code })) throw new HttpError(409, `Venue code ${code} already exists`);
  const venue = await Venue.create({ code, ...fields });
  await t3.audit(null, clock, {
    action: 'venue-created', actor: req.user, after: t3.venueView(venue)
  });
  res.status(201).json({ venue: t3.venueView(venue), message: `Venue ${code} created` });
});

const updateVenue = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const code = String(req.params.code).toUpperCase();
  const venue = await Venue.findOne({ code });
  if (!venue) throw new HttpError(404, `Venue ${code} not found`);
  const fields = validateVenueBody(req.body, true);
  if (fields.seats !== undefined && fields.seats < venue.seats) {
    // A capacity reduction must preserve every existing allocation: each
    // scheduled event at this venue must still fit individually.
    const scheduled = await Event.find({ venueCode: code, canceled: { $ne: true } }).lean();
    const blocking = scheduled.filter((e) => t3.isScheduled(e) && venueSeatsNeeded(e) > fields.seats);
    if (blocking.length) {
      throw new HttpError(409,
        `Seats cannot be reduced to ${fields.seats}: ${blocking.map((e) => `${e.code} needs ${venueSeatsNeeded(e)}`).join(', ')}`);
    }
  }
  const before = t3.venueView(venue);
  Object.assign(venue, fields);
  await venue.save();
  await t3.audit(null, clock, {
    action: 'venue-updated', actor: req.user, before, after: t3.venueView(venue)
  });
  res.json({ venue: t3.venueView(venue), message: `Venue ${code} saved` });
});

// ---------- allocation ----------
const getAllocation = wrap(async (req, res) => {
  const event = await loadEvent(null, req.params.code);
  if (req.user.role !== 'Administrator') requireOwner(event, req.user);
  res.json(await allocationView(null, event));
});

const putAllocation = wrap(async (req, res) => {
  const { settings, clock } = await clockOf();
  const { venueCode, festivalDay, sessionStartMin, sessionEndMin, version } = req.body;
  const result = await registration.withTransaction(async (session) => {
    const event = await loadEvent(session, req.params.code);
    requireOwner(event, req.user);
    if (event.status !== 'published') throw new HttpError(409, `Event ${event.code} is not published`);
    if (event.canceled) throw new HttpError(409, `Event ${event.code} has been canceled and cannot be scheduled`);
    if ((event.attendanceStatus || 'none') !== 'none') {
      throw new HttpError(409, `Attendance for ${event.code} is ${event.attendanceStatus}; the session is fixed`);
    }
    const current = await allocationView(session, event);
    if (!Number.isInteger(version) || version !== (event.scheduleVersion || 0)) {
      throw new HttpError(409,
        'This allocation is based on an obsolete version; retrieve the current allocation and retry',
        { current });
    }
    if (!festivalDates(settings.firstDate).includes(festivalDay)) {
      throw new HttpError(422, 'Festival day must be one of the three festival dates');
    }
    if (!validSession(sessionStartMin, sessionEndMin)) {
      throw new HttpError(422,
        'Sessions must begin and end on the hour or half hour between 09:00 and 18:00 with positive duration');
    }
    const venue = await Venue.findOne(
      { code: String(venueCode || '').trim().toUpperCase() }, null, t3.opt(session));
    if (!venue) throw new HttpError(404, `Venue ${venueCode} not found`);
    const need = venueSeatsNeeded(event);
    if (venue.seats < need) {
      throw new HttpError(409,
        `Venue ${venue.code} has ${venue.seats} seats but ${event.code} needs ${need}`,
        { conflicts: [{ type: 'venue', eventCode: event.code, detail: `needs ${need} seats, venue has ${venue.seats}` }] });
    }
    // Serialize concurrent allocations to this venue.
    await Venue.updateOne({ _id: venue._id }, { $inc: { allocSeq: 1 } }, t3.opt(session));

    const others = await Event.find({
      _id: { $ne: event._id }, status: 'published',
      festivalDay, canceled: { $ne: true }
    }, null, t3.opt(session)).lean();
    const overlapping = others.filter((e) => t3.isScheduled(e)
      && overlaps(sessionStartMin, sessionEndMin, e.sessionStartMin, e.sessionEndMin));
    const conflicts = [];
    for (const other of overlapping) {
      if (other.venueCode === venue.code) {
        conflicts.push({
          type: 'venue', eventCode: other.code,
          detail: `${venue.code} is already booked by ${other.code} at an overlapping time`
        });
      }
      const sharedJudges = (event.judges || []).filter(
        (j) => (other.judges || []).some((oj) => String(oj) === String(j)));
      for (const judgeId of sharedJudges) {
        const judge = await User.findById(judgeId, null, t3.opt(session)).lean();
        conflicts.push({
          type: 'judge', eventCode: other.code,
          detail: `Judge ${judge ? judge.name : judgeId} is assigned to ${other.code} at an overlapping time`
        });
      }
    }
    const confirmed = await Entry.find(
      { event: event._id, status: 'confirmed' }, null, t3.opt(session)).lean();
    const rosterIds = confirmed.flatMap((e) => e.roster.map((m) => m.user));
    const memberName = new Map(confirmed.flatMap(
      (e) => e.roster.map((m) => [String(m.user), m.name])));
    // Serialize concurrent allocations sharing a confirmed participant.
    if (rosterIds.length) {
      await User.updateMany({ _id: { $in: rosterIds } }, { $inc: { __v: 1 } }, t3.opt(session));
    }
    const pConflicts = await t3.participantConflicts(
      session, event, festivalDay, sessionStartMin, sessionEndMin, rosterIds, null);
    const seen = new Set();
    for (const c of pConflicts) {
      const key = `${c.userId}:${c.eventCode}`;
      if (seen.has(key)) continue;
      seen.add(key);
      conflicts.push({
        type: 'participant', eventCode: c.eventCode,
        detail: `${memberName.get(c.userId) || c.name} is confirmed in ${c.eventCode} at an overlapping time`
      });
    }
    if (conflicts.length) {
      throw new HttpError(409, 'Allocation conflicts with an existing commitment', { conflicts, current });
    }

    const before = current.schedule;
    const firstAllocation = !before;
    const updated = await Event.findOneAndUpdate(
      { _id: event._id, scheduleVersion: event.scheduleVersion || 0 },
      {
        venue: venue._id, venueCode: venue.code, festivalDay,
        sessionStartMin, sessionEndMin,
        scheduleVersion: (event.scheduleVersion || 0) + 1
      },
      { new: true, ...t3.opt(session) });
    if (!updated) {
      throw new HttpError(409,
        'This allocation is based on an obsolete version; retrieve the current allocation and retry',
        { current: await allocationView(session, await loadEvent(session, req.params.code)) });
    }
    const view = await allocationView(session, updated);
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'allocation',
      actor: req.user, before, after: view.schedule
    });
    await t3.notify(session, clock, rosterIds, {
      type: firstAllocation ? 'scheduled' : 'rescheduled',
      message: `${event.code} ${firstAllocation ? 'is scheduled' : 'has moved'} to ${venue.code} on ${festivalDay}, `
        + `${String(Math.floor(sessionStartMin / 60)).padStart(2, '0')}:${String(sessionStartMin % 60).padStart(2, '0')}–`
        + `${String(Math.floor(sessionEndMin / 60)).padStart(2, '0')}:${String(sessionEndMin % 60).padStart(2, '0')}.`,
      eventCode: event.code
    });
    // A schedule change may unblock waiting claims elsewhere.
    await registration.settle(session, clock);
    return view;
  });
  res.json({ ...result, allocation: result, message: `${result.eventCode} scheduled` });
});

// ---------- judges assignment ----------
const postJudges = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const emails = (req.body.judgeEmails || []).map((e) => String(e).trim().toLowerCase());
  if (emails.length !== 3 || new Set(emails).size !== 3) {
    throw new HttpError(422, 'Exactly three distinct judge emails are required');
  }
  const result = await registration.withTransaction(async (session) => {
    const event = await loadEvent(session, req.params.code);
    requireOwner(event, req.user);
    if (event.format !== 'Competition') throw new HttpError(409, 'Only competitions have judges');
    if (event.canceled) throw new HttpError(409, `Event ${event.code} has been canceled`);
    if (!t3.isScheduled(event)) throw new HttpError(409, `Event ${event.code} must be scheduled before judges are assigned`);
    const submitted = await Evaluation.findOne(
      { event: event._id, status: 'submitted' }, null, t3.opt(session));
    if (submitted) {
      throw new HttpError(409, 'Judge assignments are fixed once the first evaluation is submitted');
    }
    const judges = [];
    for (const email of emails) {
      const user = await User.findOne({ email }, null, t3.opt(session));
      if (!user) throw new HttpError(422, `No account exists for ${email}`);
      if (user.role !== 'Judge') throw new HttpError(422, `${email} is not a Judge account`);
      judges.push(user);
    }
    // Serialize concurrent assignments of the same judges.
    await User.updateMany({ _id: { $in: judges.map((j) => j._id) } },
      { $inc: { __v: 1 } }, t3.opt(session));
    const conflicts = [];
    const others = await Event.find({
      _id: { $ne: event._id }, status: 'published',
      festivalDay: event.festivalDay, canceled: { $ne: true }
    }, null, t3.opt(session)).lean();
    for (const other of others) {
      if (!t3.isScheduled(other)
        || !overlaps(event.sessionStartMin, event.sessionEndMin,
          other.sessionStartMin, other.sessionEndMin)) continue;
      for (const judge of judges) {
        if ((other.judges || []).some((j) => String(j) === String(judge._id))) {
          conflicts.push({
            type: 'judge', eventCode: other.code,
            detail: `Judge ${judge.name} is assigned to ${other.code} at an overlapping time`
          });
        }
      }
    }
    if (conflicts.length) throw new HttpError(409, 'Judge assignment conflicts', { conflicts });
    const before = await judgesView(session, event);
    event.judges = judges.map((j) => j._id);
    await event.save(t3.opt(session));
    const after = await judgesView(session, event);
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'judges-assigned',
      actor: req.user, before, after
    });
    await t3.notify(session, clock, judges.map((j) => j._id), {
      type: 'judge-assigned',
      message: `You are assigned to judge ${event.code} on ${event.festivalDay} at ${event.venueCode}.`,
      eventCode: event.code
    });
    return { eventCode: event.code, judges: after };
  });
  res.json({ ...result, message: `Judges assigned to ${result.eventCode}` });
});

// ---------- participant sessions ----------
const mySessions = wrap(async (req, res) => {
  const entries = await Entry.find({
    'roster.user': req.user._id, status: { $in: ['confirmed', 'waiting'] }
  }).lean();
  const events = await Event.find(
    { _id: { $in: entries.map((e) => e.event) } }).lean();
  const byId = new Map(events.map((e) => [String(e._id), e]));
  const venues = await Venue.find({}).lean();
  const venueName = new Map(venues.map((v) => [v.code, v.name]));
  const item = (entry) => {
    const event = byId.get(String(entry.event));
    const schedule = event ? t3.scheduleOf(event, venueName.get(event.venueCode)) : null;
    return {
      entryId: entry._id,
      eventCode: entry.eventCode,
      title: event ? event.title : null,
      festivalDay: schedule ? schedule.festivalDay : null,
      sessionStartMin: schedule ? schedule.sessionStartMin : null,
      sessionEndMin: schedule ? schedule.sessionEndMin : null,
      venueCode: schedule ? schedule.venueCode : null,
      venueName: schedule ? schedule.venueName : null,
      schedule,
      teamName: entry.teamName,
      status: entry.status,
      canceled: Boolean(event && event.canceled)
    };
  };
  const confirmed = entries.filter((e) => e.status === 'confirmed').map(item);
  const byTime = (a, b) => (`${a.festivalDay} ${String(a.sessionStartMin).padStart(4, '0')}`
    < `${b.festivalDay} ${String(b.sessionStartMin).padStart(4, '0')}` ? -1 : 1);
  res.json({
    confirmedScheduled: confirmed.filter((i) => i.schedule).sort(byTime),
    confirmedUnscheduled: confirmed.filter((i) => !i.schedule),
    waiting: entries.filter((e) => e.status === 'waiting').map(item)
  });
});

// ---------- cancellation ----------
const cancelEvent = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const reason = String(req.body.reason || '').trim();
  if (!reason) throw new HttpError(422, 'A cancellation reason is required');
  const result = await registration.withTransaction(async (session) => {
    const event = await loadEvent(session, req.params.code);
    if (event.canceled) return { event, repeated: true };
    if (event.status !== 'published') throw new HttpError(409, `Event ${event.code} is not published`);
    if ((event.attendanceStatus || 'none') !== 'none') {
      throw new HttpError(409, `Attendance for ${event.code} has opened; it can no longer be canceled`);
    }
    const before = {
      schedule: t3.scheduleOf(event), judges: await judgesView(session, event),
      canceled: false
    };
    const active = await Entry.find(
      { event: event._id, status: { $in: ['confirmed', 'waiting'] } }, null, t3.opt(session));
    const previouslyWithdrawn = await Entry.find(
      { event: event._id, status: 'withdrawn' }, null, t3.opt(session)).lean();
    // Invoices for confirmed entries first, so every verified payment is
    // captured for the full-refund entitlement.
    for (const entry of active.filter((e) => e.status === 'confirmed')) {
      await t3.ensureInvoice(session, entry, event, clock);
    }
    event.canceled = true;
    event.canceledAt = clock;
    event.cancellationReason = reason;
    event.venue = null; event.venueCode = null; event.festivalDay = null;
    event.sessionStartMin = null; event.sessionEndMin = null;
    event.judges = [];
    event.scheduleVersion = (event.scheduleVersion || 0) + 1;
    await event.save(t3.opt(session));

    for (const entry of active) {
      entry.status = 'withdrawn';
      entry.withdrawnAt = clock;
      entry.withdrawalReason = `Event canceled: ${reason}`;
      entry.withdrawnBy = req.user._id;
      await entry.save(t3.opt(session));
      await EntryMember.updateMany(
        { entry: entry._id, active: true }, { active: false }, t3.opt(session));
      if (entry.team) {
        await Team.updateOne({ _id: entry.team },
          { locked: false, activeEntry: null }, t3.opt(session));
      }
    }
    await Invitation.updateMany(
      { event: event._id, status: 'pending' },
      { status: 'expired', respondedAtFestival: clock }, t3.opt(session));

    const invoices = await Invoice.find({ event: event._id }, null, t3.opt(session));
    const refundChangedEntries = new Set();
    for (const invoice of invoices) {
      const pending = await Payment.find(
        { invoice: invoice._id, status: 'pending' }, null, t3.opt(session));
      for (const payment of pending) {
        payment.status = 'void';
        payment.awaitingAtCancellation = true;
        payment.decidedBy = req.user._id;
        payment.decidedFestivalAt = clock;
        await payment.save(t3.opt(session));
      }
      await Payment.updateMany(
        { invoice: invoice._id, status: 'verified' },
        { verifiedBeforeCancellation: true }, t3.opt(session));
      const oldEntitlement = invoice.refundEntitlement;
      invoice.refundEntitlement = invoice.verifiedAmount; // full, replaces earlier
      invoice.balance = 0;
      invoice.status = 'void';
      await invoice.save(t3.opt(session));
      if (invoice.refundEntitlement !== oldEntitlement) {
        refundChangedEntries.add(String(invoice.entry));
      }
    }
    const notifyIds = [
      ...active.flatMap((e) => e.roster.map((m) => m.user)),
      ...previouslyWithdrawn
        .filter((e) => refundChangedEntries.has(String(e._id)))
        .flatMap((e) => e.roster.map((m) => m.user))
    ];
    await t3.notify(session, clock, notifyIds, {
      type: 'event-canceled',
      message: `${event.code} has been canceled: ${reason}. Verified payments are fully refundable; see your statement.`,
      eventCode: event.code
    });
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'cancellation',
      actor: req.user, before,
      after: { canceled: true, canceledAt: clock, cancellationReason: reason, schedule: null, judges: [] }
    });
    await registration.settle(session, clock);
    return { event, repeated: false };
  });
  res.json({
    eventCode: result.event.code, canceled: true,
    canceledAt: result.event.canceledAt,
    cancellationReason: result.event.cancellationReason,
    message: result.repeated
      ? `${result.event.code} was already canceled; no further effect`
      : `${result.event.code} canceled`
  });
});

// ---------- attendance ----------
async function attendanceView(session, event) {
  const confirmed = await Entry.find(
    { event: event._id, status: 'confirmed' }, null, t3.opt(session))
    .sort({ sequence: 1 }).lean();
  const attMap = await t3.attendanceMap(session, event._id);
  const entries = [];
  for (const entry of confirmed) {
    const invoice = await Invoice.findOne({ entry: entry._id }, null, t3.opt(session)).lean();
    entries.push({
      entryId: entry._id,
      teamName: entry.teamName,
      settled: invoice ? invoice.balance === 0 && invoice.status !== 'void'
        ? true : invoice.status === 'settled' : false,
      members: entry.roster.map((m) => ({
        userId: m.user, name: m.name,
        status: attMap.get(`${entry._id}:${m.user}`) || null,
        captain: String(m.user) === String(entry.captain)
      }))
    });
  }
  return { eventCode: event.code, status: event.attendanceStatus || 'none', entries };
}

const openAttendance = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const result = await registration.withTransaction(async (session) => {
    const event = await loadEvent(session, req.params.code);
    requireOwner(event, req.user);
    if (event.canceled) throw new HttpError(409, `Event ${event.code} has been canceled`);
    if ((event.attendanceStatus || 'none') === 'final') {
      throw new HttpError(409, 'Attendance is final and cannot be revised');
    }
    if (event.attendanceStatus === 'open') return attendanceView(session, event);
    if (!t3.isScheduled(event)) throw new HttpError(409, `Event ${event.code} is not scheduled`);
    if (clock < new Date(event.closingAt)) {
      throw new HttpError(409, 'Attendance may open only after registration closes');
    }
    event.attendanceStatus = 'open';
    await event.save(t3.opt(session));
    const confirmed = await Entry.find(
      { event: event._id, status: 'confirmed' }, null, t3.opt(session)).lean();
    for (const entry of confirmed) {
      await t3.ensureInvoice(session, entry, event, clock);
      for (const m of entry.roster) {
        await Attendance.updateOne(
          { event: event._id, entry: entry._id, user: m.user },
          { $setOnInsert: { status: null } },
          { upsert: true, ...t3.opt(session) });
      }
    }
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'attendance-opened',
      actor: req.user, before: { attendanceStatus: 'none' }, after: { attendanceStatus: 'open' }
    });
    return attendanceView(session, event);
  });
  res.json({ ...result, message: `Attendance open for ${result.eventCode}` });
});

const getAttendance = wrap(async (req, res) => {
  const event = await loadEvent(null, req.params.code);
  requireOwner(event, req.user);
  res.json(await attendanceView(null, event));
});

const putAttendance = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const decisions = req.body.decisions || [];
  if (!Array.isArray(decisions) || !decisions.length) {
    throw new HttpError(422, 'decisions must be a non-empty array');
  }
  const result = await registration.withTransaction(async (session) => {
    const event = await loadEvent(session, req.params.code);
    requireOwner(event, req.user);
    if (event.attendanceStatus !== 'open') {
      throw new HttpError(409, 'Attendance decisions are accepted only while attendance is open');
    }
    for (const d of decisions) {
      if (!['present', 'absent'].includes(d.status)) {
        throw new HttpError(422, 'Each decision status must be present or absent');
      }
      if (!mongoose.isValidObjectId(d.entryId) || !mongoose.isValidObjectId(d.userId)) {
        throw new HttpError(422, 'Invalid entry or user identifier in decisions');
      }
      const entry = await Entry.findOne(
        { _id: d.entryId, event: event._id, status: 'confirmed' }, null, t3.opt(session));
      if (!entry) throw new HttpError(422, `Entry ${d.entryId} is not a confirmed entry for ${event.code}`);
      if (!entry.roster.some((m) => String(m.user) === String(d.userId))) {
        throw new HttpError(422, 'User is not on the submitted roster for that entry');
      }
      if (d.status === 'present') {
        const invoice = await t3.ensureInvoice(session, entry, event, clock);
        if (!(invoice.status === 'settled' && invoice.balance === 0)) {
          throw new HttpError(409,
            `Only members of fully settled entries may be marked present (${event.code} entry has balance ${invoice.balance})`);
        }
      }
      await Attendance.updateOne(
        { event: event._id, entry: entry._id, user: d.userId },
        { status: d.status },
        { upsert: true, ...t3.opt(session) });
    }
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'attendance-updated',
      actor: req.user, after: { decisions: decisions.length }
    });
    return attendanceView(session, event);
  });
  res.json({ ...result, message: `Attendance saved for ${result.eventCode}` });
});

const finalizeAttendance = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const result = await registration.withTransaction(async (session) => {
    const event = await loadEvent(session, req.params.code);
    requireOwner(event, req.user);
    if (event.attendanceStatus === 'final') return attendanceView(session, event);
    if (event.attendanceStatus !== 'open') {
      throw new HttpError(409, 'Attendance must be open before it can become final');
    }
    const confirmed = await Entry.find(
      { event: event._id, status: 'confirmed' }, null, t3.opt(session)).lean();
    const attMap = await t3.attendanceMap(session, event._id);
    const undecided = [];
    for (const entry of confirmed) {
      for (const m of entry.roster) {
        if (!attMap.get(`${entry._id}:${m.user}`)) undecided.push(m.name);
      }
    }
    if (undecided.length) {
      throw new HttpError(409,
        `Every confirmed member needs a present or absent decision first (missing: ${undecided.join(', ')})`);
    }
    event.attendanceStatus = 'final';
    await event.save(t3.opt(session));
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'attendance-finalized',
      actor: req.user, before: { attendanceStatus: 'open' }, after: { attendanceStatus: 'final' }
    });
    return attendanceView(session, event);
  });
  res.json({ ...result, message: `Attendance final for ${result.eventCode}` });
});

// ---------- judge ----------
async function eligibleTeams(session, event) {
  const confirmed = await Entry.find(
    { event: event._id, status: 'confirmed' }, null, t3.opt(session))
    .sort({ sequence: 1 }).lean();
  const isFinal = event.attendanceStatus === 'final';
  const attMap = isFinal ? await t3.attendanceMap(session, event._id) : new Map();
  return confirmed.map((entry) => {
    const q = isFinal ? t3.qualificationOf(entry, attMap)
      : { qualified: null, exclusionReason: null };
    return { entry, qualified: q.qualified, exclusionReason: q.exclusionReason };
  });
}

const judgeCompetitions = wrap(async (req, res) => {
  const events = await Event.find({
    judges: req.user._id, status: 'published', canceled: { $ne: true }
  }).lean();
  const venues = await Venue.find({}).lean();
  const venueName = new Map(venues.map((v) => [v.code, v.name]));
  const competitions = [];
  for (const event of events) {
    const teams = await eligibleTeams(null, event);
    const eligible = teams.filter((t) => t.qualified !== false);
    const evaluations = await Evaluation.find(
      { event: event._id, judge: req.user._id }).lean();
    const byEntry = new Map(evaluations.map((e) => [String(e.entry), e]));
    competitions.push({
      eventCode: event.code,
      title: event.title,
      schedule: t3.scheduleOf(event, venueName.get(event.venueCode)),
      attendanceStatus: event.attendanceStatus || 'none',
      resultsPublished: Boolean(event.resultsFirstPublishedAt),
      eligibleTeams: teams.map((t) => {
        const mine = byEntry.get(String(t.entry._id));
        return {
          entryId: t.entry._id, teamName: t.entry.teamName,
          qualified: t.qualified, exclusionReason: t.exclusionReason,
          myEvaluation: mine ? {
            status: mine.status, design: mine.design,
            execution: mine.execution, impact: mine.impact,
            draftScores: mine.draftScores || null
          } : null
        };
      }),
      progress: {
        submitted: eligible.filter(
          (t) => byEntry.get(String(t.entry._id))?.status === 'submitted').length,
        drafts: eligible.filter((t) => {
          const e = byEntry.get(String(t.entry._id));
          return e && (e.status === 'draft' || e.draftScores);
        }).length,
        totalEligible: event.attendanceStatus === 'final'
          ? teams.filter((t) => t.qualified).length : teams.length
      }
    });
  }
  res.json({ competitions });
});

const putEvaluation = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const { mode } = req.body;
  if (!['draft', 'submit'].includes(mode)) {
    throw new HttpError(422, "mode must be 'draft' or 'submit'");
  }
  const scores = {};
  for (const field of ['design', 'execution', 'impact']) {
    const value = req.body[field];
    if (value === undefined || value === null) {
      if (mode === 'submit') throw new HttpError(422, `A submission requires all three scores (${field} missing)`);
      scores[field] = null;
    } else if (!Number.isInteger(value) || value < 0 || value > 100) {
      throw new HttpError(422, `${field} must be a whole score from 0 through 100`);
    } else scores[field] = value;
  }
  if (!mongoose.isValidObjectId(req.params.entryId)) throw new HttpError(400, 'Invalid entry identifier');
  const result = await registration.withTransaction(async (session) => {
    const entry = await Entry.findById(req.params.entryId, null, t3.opt(session));
    if (!entry) throw new HttpError(404, 'Entry not found');
    const event = await Event.findById(entry.event, null, t3.opt(session));
    if (!event || event.format !== 'Competition') throw new HttpError(409, 'Entry is not in a competition');
    if (!(event.judges || []).some((j) => String(j) === String(req.user._id))) {
      throw new HttpError(403, 'You are not assigned to judge this competition');
    }
    if (event.canceled) throw new HttpError(409, `Event ${event.code} has been canceled`);
    if (entry.status !== 'confirmed') throw new HttpError(409, 'Entry is not a confirmed team');
    if (event.resultsFirstPublishedAt) {
      throw new HttpError(409, 'Results are published; ordinary evaluation edits are locked');
    }
    if (event.attendanceStatus === 'final') {
      const q = t3.qualificationOf(entry, await t3.attendanceMap(session, event._id));
      if (!q.qualified) throw new HttpError(409, `Team is not eligible: ${q.exclusionReason}`);
    } else if (mode === 'submit') {
      throw new HttpError(409, 'Scores may be submitted only after attendance is final');
    }
    let evaluation = await Evaluation.findOne(
      { event: event._id, entry: entry._id, judge: req.user._id }, null, t3.opt(session));
    if (!evaluation) {
      evaluation = new Evaluation({
        event: event._id, entry: entry._id, judge: req.user._id, status: 'draft'
      });
    }
    if (mode === 'draft') {
      if (evaluation.status === 'submitted') {
        evaluation.draftScores = scores; // unfinished revision, submitted stands
      } else {
        Object.assign(evaluation, scores);
      }
    } else {
      Object.assign(evaluation, scores);
      evaluation.status = 'submitted';
      evaluation.draftScores = null;
      evaluation.versions.push({ ...scores, author: req.user._id, festivalAt: clock });
    }
    await evaluation.save(t3.opt(session));
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code,
      action: mode === 'submit' ? 'evaluation-submitted' : 'evaluation-draft',
      actor: req.user,
      after: { entryId: String(entry._id), ...scores }
    });
    return evaluation;
  });
  res.json({
    evaluation: {
      id: result._id, entryId: result.entry, status: result.status,
      design: result.design, execution: result.execution, impact: result.impact,
      draftScores: result.draftScores || null,
      versions: result.versions
    },
    message: mode === 'submit' ? 'Evaluation submitted' : 'Draft saved'
  });
});

// ---------- results ----------
const publishResults = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const result = await registration.withTransaction(async (session) => {
    const event = await loadEvent(session, req.params.code);
    requireOwner(event, req.user);
    if (event.format !== 'Competition') throw new HttpError(409, 'Only competitions publish results');
    if (event.canceled) throw new HttpError(409, `Event ${event.code} has been canceled`);
    if (event.resultsFirstPublishedAt) {
      throw new HttpError(409, 'Results are already published; the first ranking is immutable');
    }
    if (event.attendanceStatus !== 'final') {
      throw new HttpError(409, 'Attendance must be final before results are published');
    }
    if ((event.judges || []).length !== 3) {
      throw new HttpError(409, 'Three assigned judges are required before publication');
    }
    const teams = await eligibleTeams(session, event);
    const qualified = teams.filter((t) => t.qualified);
    if (!qualified.length) throw new HttpError(409, 'At least one team must qualify');
    const submitted = await Evaluation.find(
      { event: event._id, status: 'submitted' }, null, t3.opt(session)).lean();
    for (const t of qualified) {
      const mine = submitted.filter((e) => String(e.entry) === String(t.entry._id)
        && (event.judges || []).some((j) => String(j) === String(e.judge)));
      if (mine.length < 3) {
        throw new HttpError(409,
          `Team ${t.entry.teamName} has ${mine.length} of 3 submitted evaluations`);
      }
    }
    const rankings = await t3.buildRankings(
      session, event, qualified.map((t) => t.entry), []);
    const appealDeadline = new Date(clock.getTime() + 12 * 60 * 60 * 1000);
    const publication = await Publication.create([{
      event: event._id, eventCode: event.code, version: 1,
      rankings: rankings.map((r) => ({
        entry: r.entry, teamName: r.teamName, rank: r.rank, total: r.total,
        designAvg: r.designAvg, executionAvg: r.executionAvg,
        impactAvg: r.impactAvg, sequence: r.sequence
      })),
      publishedBy: req.user._id, publishedFestivalAt: clock,
      appealDeadline, adjustments: []
    }], t3.opt(session)).then((docs) => docs[0]);
    event.resultsFirstPublishedAt = clock;
    await event.save(t3.opt(session));
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'results-published',
      actor: req.user, after: { version: 1, teams: rankings.length, appealDeadline }
    });
    await t3.notify(session, clock,
      qualified.flatMap((t) => t.entry.roster.map((m) => m.user)), {
        type: 'results-published',
        message: `Results for ${event.code} are published. Appeals close 12 festival hours after publication.`,
        eventCode: event.code
      });
    return publication;
  });
  res.status(201).json({
    eventCode: result.eventCode, version: result.version,
    rankings: result.rankings.map(t3.rankingView),
    publishedFestivalAt: result.publishedFestivalAt,
    appealDeadline: result.appealDeadline,
    message: `Results published for ${result.eventCode}`
  });
});

const listResults = wrap(async (req, res) => {
  const publications = await Publication.find({}).sort({ eventCode: 1, version: 1 }).lean();
  const byCode = new Map();
  for (const p of publications) {
    if (!byCode.has(p.eventCode)) {
      byCode.set(p.eventCode, {
        eventCode: p.eventCode, versions: [], latestVersion: 0,
        firstPublishedFestivalAt: p.publishedFestivalAt, appealDeadline: p.appealDeadline
      });
    }
    const item = byCode.get(p.eventCode);
    item.versions.push(p.version);
    item.latestVersion = Math.max(item.latestVersion, p.version);
  }
  const events = await Event.find(
    { code: { $in: [...byCode.keys()] } }).lean();
  const title = new Map(events.map((e) => [e.code, e.title]));
  res.json({
    results: [...byCode.values()].map((r) => ({ ...r, title: title.get(r.eventCode) || null }))
  });
});

const getResults = wrap(async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  const publications = await Publication.find({ eventCode: code }).sort({ version: 1 }).lean();
  if (!publications.length) throw new HttpError(404, `No published results for ${code}`);
  const wanted = req.query.version ? Number(req.query.version) : null;
  const publication = wanted
    ? publications.find((p) => p.version === wanted)
    : publications[publications.length - 1];
  if (!publication) throw new HttpError(404, `No version ${req.query.version} for ${code}`);
  const event = await Event.findOne({ code }).lean();
  res.json({
    eventCode: code,
    title: event ? event.title : null,
    version: publication.version,
    versions: publications.map((p) => p.version),
    rankings: publication.rankings.map(t3.rankingView),
    publishedFestivalAt: publication.publishedFestivalAt,
    appealDeadline: publication.appealDeadline,
    adjustments: publication.adjustments
  });
});

// ---------- appeals ----------
const appealView = (a) => ({
  id: a._id, eventCode: a.eventCode, entryId: a.entry, teamName: a.teamName,
  appellant: a.appellant, criterion: a.criterion, grounds: a.grounds,
  status: a.status, submittedFestivalAt: a.submittedFestivalAt,
  rankingVersionAtSubmission: a.rankingVersionAtSubmission,
  rulingReason: a.rulingReason, certifiedScore: a.certifiedScore,
  ruledBy: a.ruledBy, ruledFestivalAt: a.ruledFestivalAt
});

const postAppeal = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const criterion = String(req.body.criterion || '').toLowerCase();
  if (!['design', 'execution', 'impact'].includes(criterion)) {
    throw new HttpError(422, 'Criterion must be design, execution or impact');
  }
  const grounds = String(req.body.grounds || '').trim();
  if (!grounds) throw new HttpError(422, 'Written grounds are required');
  if (!mongoose.isValidObjectId(req.body.entryId)) throw new HttpError(422, 'entryId is required');
  const result = await registration.withTransaction(async (session) => {
    const event = await loadEvent(session, req.params.code);
    if (!event.resultsFirstPublishedAt) throw new HttpError(409, 'Results are not published yet');
    const deadline = new Date(event.resultsFirstPublishedAt).getTime() + 12 * 60 * 60 * 1000;
    if (clock < new Date(event.resultsFirstPublishedAt) || clock.getTime() >= deadline) {
      throw new HttpError(409, 'The 12-hour appeal window has closed');
    }
    const entry = await Entry.findOne(
      { _id: req.body.entryId, event: event._id }, null, t3.opt(session));
    if (!entry) throw new HttpError(404, 'Entry not found for this event');
    if (String(entry.captain) !== String(req.user._id)) {
      throw new HttpError(403, 'Only the recorded captain of a ranked team may appeal');
    }
    const latest = await Publication.findOne({ event: event._id }, null, t3.opt(session))
      .sort({ version: -1 });
    if (!latest || !latest.rankings.some((r) => String(r.entry) === String(entry._id))) {
      throw new HttpError(409, 'Only a ranked team may appeal');
    }
    const existing = await Appeal.findOne(
      { event: event._id, entry: entry._id }, null, t3.opt(session));
    if (existing) {
      if (String(existing.appellant) === String(req.user._id)
        && existing.criterion === criterion && existing.grounds === grounds) {
        return { appeal: existing, repeated: true };
      }
      throw new HttpError(409, 'This team has already appealed once in this competition');
    }
    const appeal = await Appeal.create([{
      event: event._id, eventCode: event.code, entry: entry._id,
      teamName: entry.teamName, appellant: req.user._id, criterion, grounds,
      status: 'pending', submittedFestivalAt: clock,
      rankingVersionAtSubmission: latest.version
    }], t3.opt(session)).then((docs) => docs[0]);
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'appeal-submitted',
      actor: req.user,
      after: { appealId: String(appeal._id), entryId: String(entry._id), criterion }
    });
    return { appeal, repeated: false };
  });
  res.status(result.repeated ? 200 : 201).json({
    appeal: appealView(result.appeal),
    message: result.repeated ? 'Appeal already recorded' : 'Appeal submitted'
  });
});

const myAppeals = wrap(async (req, res) => {
  const appeals = await Appeal.find({ appellant: req.user._id })
    .sort({ submittedFestivalAt: -1 }).lean();
  res.json({ appeals: appeals.map(appealView) });
});

const adminAppeals = wrap(async (req, res) => {
  const query = {};
  if (req.query.status) query.status = req.query.status;
  if (req.query.event) query.eventCode = String(req.query.event).toUpperCase();
  const appeals = await Appeal.find(query).sort({ submittedFestivalAt: 1 }).lean();
  res.json({ appeals: appeals.map(appealView) });
});

const ruleAppeal = wrap(async (req, res) => {
  const { clock } = await clockOf();
  const { decision, certifiedScore, rankingVersion } = req.body;
  const reason = String(req.body.reason || '').trim();
  if (!['accepted', 'rejected'].includes(decision)) {
    throw new HttpError(422, "decision must be 'accepted' or 'rejected'");
  }
  if (!reason) throw new HttpError(422, 'A ruling reason is required');
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid appeal identifier');
  const result = await registration.withTransaction(async (session) => {
    const appeal = await Appeal.findById(req.params.id, null, t3.opt(session));
    if (!appeal) throw new HttpError(404, 'Appeal not found');
    if (appeal.status !== 'pending') {
      if (appeal.status === decision
        && (decision === 'rejected' || appeal.certifiedScore === certifiedScore)) {
        return { appeal, repeated: true, publication: null };
      }
      throw new HttpError(409, 'This appeal has already been ruled on');
    }
    const event = await Event.findById(appeal.event, null, t3.opt(session));
    const latest = await Publication.findOne({ event: appeal.event }, null, t3.opt(session))
      .sort({ version: -1 });
    if (!latest) throw new HttpError(409, 'No published ranking exists');
    if (Number(rankingVersion) !== latest.version) {
      throw new HttpError(409,
        `Ranking version ${rankingVersion} is superseded; review current version ${latest.version} and rule again`,
        { currentVersion: latest.version });
    }
    let publication = null;
    if (decision === 'accepted') {
      if (!Number.isInteger(certifiedScore) || certifiedScore < 0 || certifiedScore > 100) {
        throw new HttpError(422, 'Certified score must be a whole score from 0 through 100');
      }
      const current = latest.rankings.find((r) => String(r.entry) === String(appeal.entry));
      const disputedAvg = current[`${appeal.criterion}Avg`];
      if (certifiedScore === disputedAvg) {
        throw new HttpError(422,
          `Certified score must differ from the disputed ${appeal.criterion} average (${display2(disputedAvg)})`);
      }
      const teams = await eligibleTeams(session, event);
      const qualified = teams.filter((t) => t.qualified).map((t) => t.entry);
      const adjustments = [
        ...(latest.adjustments || []).filter(
          (a) => !(String(a.entry) === String(appeal.entry) && a.criterion === appeal.criterion)),
        { entry: appeal.entry, criterion: appeal.criterion, certifiedScore }
      ];
      const rankings = await t3.buildRankings(session, event, qualified, adjustments);
      publication = await Publication.create([{
        event: event._id, eventCode: event.code, version: latest.version + 1,
        rankings: rankings.map((r) => ({
          entry: r.entry, teamName: r.teamName, rank: r.rank, total: r.total,
          designAvg: r.designAvg, executionAvg: r.executionAvg,
          impactAvg: r.impactAvg, sequence: r.sequence
        })),
        publishedBy: req.user._id, publishedFestivalAt: clock,
        appealDeadline: latest.appealDeadline, adjustments
      }], t3.opt(session)).then((docs) => docs[0]);
      // Notify appellant and members whose rank or displayed score changed.
      const oldByEntry = new Map(latest.rankings.map((r) => [String(r.entry), r]));
      const changedEntryIds = rankings.filter((r) => {
        const old = oldByEntry.get(String(r.entry));
        return old && (old.rank !== r.rank || display2(old.total) !== display2(r.total));
      }).map((r) => String(r.entry));
      const changedEntries = qualified.filter((e) => changedEntryIds.includes(String(e._id)));
      await t3.notify(session, clock, [
        appeal.appellant,
        ...changedEntries.flatMap((e) => e.roster.map((m) => m.user))
      ], {
        type: 'appeal-ruled',
        message: `An appeal in ${event.code} was accepted and ranking version ${publication.version} is published.`,
        eventCode: event.code
      });
    } else {
      await t3.notify(session, clock, [appeal.appellant], {
        type: 'appeal-ruled',
        message: `Your appeal in ${event.code} was rejected: ${reason}`,
        eventCode: event.code
      });
    }
    appeal.status = decision;
    appeal.rulingReason = reason;
    appeal.certifiedScore = decision === 'accepted' ? certifiedScore : null;
    appeal.ruledBy = req.user._id;
    appeal.ruledFestivalAt = clock;
    await appeal.save(t3.opt(session));
    await t3.audit(session, clock, {
      event: event._id, eventCode: event.code, action: 'appeal-ruling',
      actor: req.user,
      before: { appealId: String(appeal._id), status: 'pending', rankingVersion: latest.version },
      after: {
        status: decision, criterion: appeal.criterion,
        certifiedScore: appeal.certifiedScore, reason,
        newRankingVersion: publication ? publication.version : null
      }
    });
    return { appeal, repeated: false, publication };
  });
  res.json({
    appeal: appealView(result.appeal),
    publication: result.publication ? {
      version: result.publication.version,
      rankings: result.publication.rankings.map(t3.rankingView)
    } : null,
    message: result.repeated ? 'Ruling already recorded' : `Appeal ${decision}`
  });
});

module.exports = {
  getProgram, listVenues, createVenue, updateVenue,
  getAllocation, putAllocation, postJudges, mySessions, cancelEvent,
  openAttendance, getAttendance, putAttendance, finalizeAttendance,
  judgeCompetitions, putEvaluation,
  publishResults, listResults, getResults,
  postAppeal, myAppeals, adminAppeals, ruleAppeal,
  wrap, clockOf, loadEvent
};
