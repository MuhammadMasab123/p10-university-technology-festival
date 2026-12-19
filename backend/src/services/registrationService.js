const mongoose = require('mongoose');
const Event = require('../models/Event');
const Entry = require('../models/Entry');
const EntryMember = require('../models/EntryMember');
const Team = require('../models/Team');
const Invitation = require('../models/Invitation');
const Notice = require('../models/Notice');
const Counter = require('../models/Counter');
const { deriveState } = require('../utils/festivalRules');
const {
  sortWaiting, blockingMembers, isEligible, compareSettlementEvents, MAX_CONFIRMED
} = require('../utils/entryRules');
const task3 = require('./task3Service');

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function withTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await fn(session); });
    return result;
  } finally { await session.endSession(); }
}

const opt = (session) => (session ? { session } : {});

async function notify(session, clock, recipients, { type, message, eventCode, entry, team, teamName }) {
  const unique = [...new Set(recipients.map(String))];
  if (!unique.length) return;
  await Notice.insertMany(unique.map((recipient) => ({
    recipient, type, message, eventCode: eventCode || null,
    entry: entry || null, team: team || null, teamName: teamName || null,
    createdAtFestival: clock
  })), opt(session));
}

async function confirmedCounts(session, userIds) {
  const ids = [...new Set((userIds || []).map(String))];
  const query = { status: 'confirmed' };
  if (ids.length) query['roster.user'] = { $in: ids };
  const entries = await Entry.find(query, null, opt(session)).lean();
  const counts = new Map(ids.map((id) => [id, 0]));
  for (const e of entries) {
    for (const m of e.roster) {
      const id = String(m.user);
      if (!ids.length || counts.has(id)) counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  return counts;
}

async function occupancy(session, eventIds) {
  const query = { status: { $in: ['confirmed', 'waiting'] } };
  if (eventIds) query.event = { $in: eventIds };
  const entries = await Entry.find(query, null, opt(session)).lean();
  const map = new Map();
  for (const e of entries) {
    const key = String(e.event);
    if (!map.has(key)) map.set(key, { confirmed: 0, waiting: 0 });
    map.get(key)[e.status] += 1;
  }
  return map;
}

function attachOccupancy(eventObj, occ) {
  const o = occ.get(String(eventObj._id)) || { confirmed: 0, waiting: 0 };
  return {
    ...eventObj,
    occupancy: o.confirmed,
    vacancies: Math.max(0, eventObj.capacity - o.confirmed),
    queueSize: o.waiting
  };
}

// Promote eligible waiting entries into vacancies across all open events.
// Earliest closing first, code ascending on ties; blocked entries keep their
// position but do not stop later eligible entries taking a vacancy.
async function settle(session, clock) {
  let promotedAny = true;
  const promoted = [];
  while (promotedAny) {
    promotedAny = false;
    const events = await Event.find({ status: 'published' }, null, opt(session)).lean();
    const open = events.filter((e) => !e.canceled && deriveState(e, clock) === 'Open')
      .sort(compareSettlementEvents);
    for (const event of open) {
      let confirmed = await Entry.countDocuments(
        { event: event._id, status: 'confirmed' }, opt(session));
      while (confirmed < event.capacity) {
        const waiting = sortWaiting(await Entry.find(
          { event: event._id, status: 'waiting' }, null, opt(session)));
        if (!waiting.length) break;
        const counts = await confirmedCounts(session,
          waiting.flatMap((w) => w.roster.map((m) => m.user)));
        // Allowance and schedule conflict both block confirmation; skipped
        // claims retain their places and later eligible claims may pass.
        let next = null;
        for (const candidate of waiting) {
          if (!isEligible(candidate, counts)) continue;
          const conflicts = await task3.hasScheduleConflict(session, event,
            candidate.roster.map((m) => m.user), candidate._id);
          if (!conflicts.length) { next = candidate; break; }
        }
        if (!next) break;
        next.status = 'confirmed';
        next.confirmedAt = clock;
        await next.save(opt(session));
        await task3.ensureInvoice(session, next, event, clock);
        confirmed += 1;
        promotedAny = true;
        promoted.push(next);
        await notify(session, clock, next.roster.map((m) => m.user), {
          type: 'promotion',
          message: `Your entry for ${event.code}${next.teamName ? ` (team ${next.teamName})` : ''} has been promoted from the waiting list and is now confirmed.`,
          eventCode: event.code, entry: next._id, team: next.team, teamName: next.teamName
        });
      }
    }
  }
  return promoted;
}

// At each closing time: pending invitations and waiting entries expire,
// waiting teams unlock, confirmations stand. Idempotent; every closing
// crossed by a clock advance takes effect.
async function expireClosings(session, clock) {
  const events = await Event.find(
    { status: 'published', canceled: { $ne: true }, closingAt: { $lte: clock } }, null, opt(session))
    .sort({ closingAt: 1, code: 1 });
  for (const event of events) {
    const waiting = await Entry.find(
      { event: event._id, status: 'waiting' }, null, opt(session));
    for (const entry of waiting) {
      entry.status = 'expired';
      await entry.save(opt(session));
      await EntryMember.updateMany(
        { entry: entry._id, active: true }, { active: false }, opt(session));
      if (entry.team) {
        await Team.updateOne({ _id: entry.team },
          { locked: false, activeEntry: null }, opt(session));
      }
      await notify(session, clock, entry.roster.map((m) => m.user), {
        type: 'waiting-expired',
        message: `Registration for ${event.code} has closed and your waiting-list entry${entry.teamName ? ` (team ${entry.teamName})` : ''} has expired.`,
        eventCode: event.code, entry: entry._id, team: entry.team, teamName: entry.teamName
      });
    }
    await Invitation.updateMany(
      { event: event._id, status: 'pending' },
      { status: 'expired', respondedAtFestival: clock }, opt(session));
  }
}

async function nextSequence(session) {
  const counter = await Counter.findOneAndUpdate(
    { key: 'entry' }, { $inc: { seq: 1 } },
    { upsert: true, new: true, ...opt(session) });
  return counter.seq;
}

function rosterOf(users) {
  return users.map((u) => ({
    user: u._id, name: u.name, email: u.email, academicDivision: u.academicDivision
  }));
}

async function submitEntry(session, clock, event, { team, entrantUser, rosterUsers, captainUser, idempotencyKey }) {
  if (event.canceled) {
    throw new HttpError(409, `Event ${event.code} has been canceled`);
  }
  if (deriveState(event, clock) !== 'Open') {
    throw new HttpError(409, `Event ${event.code} is not open for registration`);
  }
  if (idempotencyKey) {
    const existing = await Entry.findOne({ idempotencyKey }, null, opt(session));
    if (existing) return { entry: existing, duplicate: true };
  }
  // Eligible waiting entries precede new applicants.
  await settle(session, clock);

  const rosterIds = rosterUsers.map((u) => String(u._id));
  const activeClash = await EntryMember.findOne(
    { event: event._id, user: { $in: rosterIds }, active: true }, null, opt(session));
  if (activeClash) {
    const existing = await Entry.findById(activeClash.entry, null, opt(session));
    // Duplicate submission of the same entry: return it, never a second one.
    if (existing && ((team && String(existing.team) === String(team._id))
      || (!team && String(existing.entrant) === String(entrantUser._id)))) {
      return { entry: existing, duplicate: true };
    }
    throw new HttpError(409, 'A member already has an active entry for this event');
  }

  const confirmed = await Entry.countDocuments(
    { event: event._id, status: 'confirmed' }, opt(session));
  const vacancy = confirmed < event.capacity;
  const counts = await confirmedCounts(session, rosterIds);
  const blocked = rosterUsers.filter((u) => (counts.get(String(u._id)) || 0) >= MAX_CONFIRMED);
  if (vacancy && blocked.length) {
    throw new HttpError(409,
      `Entry declined: ${blocked.map((u) => u.name).join(', ')} has reached the limit of ${MAX_CONFIRMED} confirmed entries`);
  }
  // A schedule conflict prevents confirmation but not joining the queue:
  // with a vacancy the claim waits (and is skipped by settlement while the
  // conflict lasts) instead of being declined.
  const scheduleConflicts = vacancy
    ? await task3.hasScheduleConflict(session, event, rosterIds, null) : [];
  const confirmNow = vacancy && !scheduleConflicts.length;

  const entry = new Entry({
    event: event._id,
    eventCode: event.code,
    format: event.format,
    team: team ? team._id : null,
    teamName: team ? team.name : null,
    entrant: entrantUser ? entrantUser._id : null,
    captain: captainUser._id,
    roster: rosterOf(rosterUsers),
    division: captainUser.academicDivision,
    status: confirmNow ? 'confirmed' : 'waiting',
    sequence: await nextSequence(session),
    submittedAt: clock,
    confirmedAt: confirmNow ? clock : null,
    idempotencyKey: idempotencyKey || null
  });
  await entry.save(opt(session));
  if (confirmNow) await task3.ensureInvoice(session, entry, event, clock);
  await EntryMember.insertMany(rosterUsers.map((u) => ({
    entry: entry._id, event: event._id, user: u._id, active: true
  })), opt(session));

  if (team) {
    team.locked = true;
    team.activeEntry = entry._id;
    await team.save(opt(session));
    await Invitation.updateMany(
      { team: team._id, status: 'pending' },
      { status: 'expired', respondedAtFestival: clock }, opt(session));
  }
  await notify(session, clock, rosterIds, {
    type: confirmNow ? 'confirmed' : 'waiting',
    message: confirmNow
      ? `Your entry for ${event.code}${team ? ` (team ${team.name})` : ''} is confirmed.`
      : scheduleConflicts.length
        ? `Your entry for ${event.code}${team ? ` (team ${team.name})` : ''} is on the waiting list because a member is already confirmed in an overlapping session (${[...new Set(scheduleConflicts.map((c) => c.eventCode))].join(', ')}).`
        : `Your entry for ${event.code}${team ? ` (team ${team.name})` : ''} is on the waiting list.`,
    eventCode: event.code, entry: entry._id,
    team: team ? team._id : null, teamName: team ? team.name : null
  });
  return { entry, duplicate: false };
}

async function withdrawEntry(session, clock, entry, actor, reason) {
  if (entry.status === 'withdrawn') return { entry, repeated: true };
  if (!['confirmed', 'waiting'].includes(entry.status)) {
    throw new HttpError(409, 'Only an active entry may be withdrawn');
  }
  const event = await Event.findById(entry.event, null, opt(session));
  if (!event || deriveState(event, clock) === 'Closed' || clock >= new Date(event.closingAt)) {
    throw new HttpError(409, `Registration for ${entry.eventCode} has closed; entries can no longer be withdrawn`);
  }
  const wasConfirmed = entry.status === 'confirmed';
  const isOwner = String(event.organizer) === String(actor._id);
  const isEntrant = entry.entrant && String(entry.entrant) === String(actor._id);
  const isCaptain = String(entry.captain) === String(actor._id);
  if (!isOwner && !isEntrant && !isCaptain) {
    throw new HttpError(403, 'Only the entrant, the team captain or the event owner may withdraw this entry');
  }
  if (isOwner && !isEntrant && !isCaptain && !(reason && reason.trim())) {
    throw new HttpError(422, 'The event owner must give a reason for withdrawing an entry');
  }
  entry.status = 'withdrawn';
  entry.withdrawnAt = clock;
  entry.withdrawalReason = reason && reason.trim() ? reason.trim() : null;
  entry.withdrawnBy = actor._id;
  await entry.save(opt(session));
  await EntryMember.updateMany(
    { entry: entry._id, active: true }, { active: false }, opt(session));
  if (entry.team) {
    await Team.updateOne({ _id: entry.team },
      { locked: false, activeEntry: null }, opt(session));
  }
  if (wasConfirmed) {
    // Voluntary withdrawal: 80% of verified; organizer withdrawal: 100%.
    // Void outstanding balance and any pending payment.
    const invoice = await task3.ensureInvoice(session, entry, event, clock);
    const organizerWithdrawal = isOwner && !isEntrant && !isCaptain;
    await task3.voidInvoice(session, clock, invoice,
      organizerWithdrawal ? 100 : 80, actor, 'withdrawal-refund');
  }
  await notify(session, clock, entry.roster.map((m) => m.user), {
    type: 'withdrawal',
    message: `Your entry for ${entry.eventCode}${entry.teamName ? ` (team ${entry.teamName})` : ''} has been withdrawn${entry.withdrawalReason ? `: ${entry.withdrawalReason}` : ''}.`,
    eventCode: entry.eventCode, entry: entry._id, team: entry.team, teamName: entry.teamName
  });
  await settle(session, clock);
  return { entry, repeated: false };
}

async function expireOtherInvitations(session, clock, userId, eventId, exceptTeamId) {
  const query = { recipient: userId, event: eventId, status: 'pending' };
  if (exceptTeamId) query.team = { $ne: exceptTeamId };
  await Invitation.updateMany(query,
    { status: 'expired', respondedAtFestival: clock }, opt(session));
}

module.exports = {
  HttpError, withTransaction, opt, notify, confirmedCounts, occupancy,
  attachOccupancy, settle, expireClosings, submitEntry, withdrawEntry,
  expireOtherInvitations, blockingMembers
};
