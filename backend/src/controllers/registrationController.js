const Event = require('../models/Event');
const Entry = require('../models/Entry');
const Team = require('../models/Team');
const Invitation = require('../models/Invitation');
const Notice = require('../models/Notice');
const User = require('../models/User');
const { getSettings } = require('../utils/festivalClock');
const { deriveState } = require('../utils/festivalRules');
const { sortWaiting, blockingMembers, remainingAllowance, MAX_TEAM, MIN_TEAM } = require('../utils/entryRules');
const svc = require('../services/registrationService');
const { HttpError } = svc;

function entryJSON(e) {
  const o = e.toObject ? e.toObject() : e;
  return { ...o, entryId: String(o._id) };
}
async function teamJSON(team, session) {
  const o = team.toObject ? team.toObject() : team;
  const [members, invitations, event] = await Promise.all([
    User.find({ _id: { $in: o.members } }, null, svc.opt(session)).lean(),
    Invitation.find({ team: o._id, status: 'pending' }, null, svc.opt(session))
      .populate('recipient', 'name email').lean(),
    Event.findById(o.event, null, svc.opt(session)).lean()
  ]);
  const byId = new Map(members.map((m) => [String(m._id), m]));
  let registrationStatus = 'not entered';
  if (o.activeEntry) {
    const entry = await Entry.findById(o.activeEntry, null, svc.opt(session)).lean();
    if (entry) registrationStatus = entry.status;
  }
  return {
    ...o,
    captain: byId.get(String(o.captain))
      ? { id: o.captain, name: byId.get(String(o.captain)).name, email: byId.get(String(o.captain)).email }
      : { id: o.captain },
    roster: o.members.map((id) => {
      const m = byId.get(String(id));
      return m ? { id: m._id, name: m.name, email: m.email, academicDivision: m.academicDivision } : { id };
    }),
    outstandingInvitations: invitations.map((i) => ({
      id: i._id, recipient: i.recipient, status: i.status, createdAtFestival: i.createdAtFestival
    })),
    registrationStatus,
    eventState: event ? deriveState(event, new Date()) : null
  };
}
function invitationJSON(i, userId) {
  const o = i.toObject ? i.toObject() : i;
  return {
    ...o,
    direction: String(o.recipient._id || o.recipient) === String(userId) ? 'received' : 'sent'
  };
}

async function clock() {
  const settings = await getSettings();
  return new Date(settings.clock);
}
function fail(res, error) {
  if (error instanceof HttpError) return res.status(error.status).json({ message: error.message });
  if (error.code === 11000) return res.status(409).json({ message: 'Duplicate submission rejected; records unchanged' });
  throw error;
}

// ---- Entries -------------------------------------------------------------
async function enterWorkshop(req, res, next) {
  try {
    const now = await clock();
    const result = await svc.withTransaction(async (session) => {
      const event = await Event.findOne({ code: req.params.code }, null, svc.opt(session));
      if (!event || event.status !== 'published') throw new HttpError(404, `Event ${req.params.code} not found`);
      if (event.format !== 'Workshop') throw new HttpError(422, `${event.code} is a competition; enter as a team`);
      return svc.submitEntry(session, now, event, {
        team: null, entrantUser: req.user, rosterUsers: [req.user], captainUser: req.user,
        idempotencyKey: req.body.idempotencyKey || req.headers['idempotency-key']
      });
    });
    res.status(result.duplicate ? 200 : 201).json({
      entry: entryJSON(result.entry),
      message: result.duplicate ? 'Already entered; no second entry created'
        : `Entry ${result.entry.status} for ${req.params.code}`
    });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

async function enterTeam(req, res, next) {
  try {
    const now = await clock();
    const result = await svc.withTransaction(async (session) => {
      const team = await Team.findById(req.params.teamId, null, svc.opt(session));
      if (!team) throw new HttpError(404, 'Team not found');
      if (String(team.captain) !== String(req.user._id)) {
        throw new HttpError(403, 'Only the captain may enter the team');
      }
      if (team.locked) throw new HttpError(409, 'Team roster is locked by an active entry');
      if (team.members.length < MIN_TEAM || team.members.length > MAX_TEAM) {
        throw new HttpError(422, `A team entry must submit ${MIN_TEAM} to ${MAX_TEAM} accepted members together (currently ${team.members.length})`);
      }
      const event = await Event.findById(team.event, null, svc.opt(session));
      if (!event || event.status !== 'published') throw new HttpError(404, 'Competition not found');
      const rosterUsers = await User.find({ _id: { $in: team.members } }, null, svc.opt(session));
      const ordered = team.members.map((id) => rosterUsers.find((u) => String(u._id) === String(id)));
      return svc.submitEntry(session, now, event, {
        team, entrantUser: null, rosterUsers: ordered, captainUser: req.user,
        idempotencyKey: req.body.idempotencyKey || req.headers['idempotency-key']
      });
    });
    res.status(result.duplicate ? 200 : 201).json({
      entry: entryJSON(result.entry),
      message: result.duplicate ? 'Already entered; no second entry created'
        : `Team entry ${result.entry.status} for ${result.entry.eventCode}`
    });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

async function withdraw(req, res, next) {
  try {
    const now = await clock();
    const result = await svc.withTransaction(async (session) => {
      const entry = await Entry.findById(req.params.entryId, null, svc.opt(session));
      if (!entry) throw new HttpError(404, 'Entry not found');
      return svc.withdrawEntry(session, now, entry, req.user, req.body.reason);
    });
    res.json({
      entry: entryJSON(result.entry),
      message: result.repeated ? 'Entry was already withdrawn; no further effect' : 'Entry withdrawn'
    });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

async function myEntries(req, res, next) {
  try {
    const now = await clock();
    const entries = await Entry.find({ 'roster.user': req.user._id })
      .sort({ submittedAt: -1, sequence: -1 }).lean();
    const counts = await svc.confirmedCounts(null, [req.user._id]);
    const used = counts.get(String(req.user._id)) || 0;
    res.json({
      entries: entries.map(entryJSON),
      confirmations: entries.filter((e) => e.status === 'confirmed').map(entryJSON),
      allowance: { used, remaining: remainingAllowance(used), limit: 3 },
      festivalNow: now
    });
  } catch (error) { next(error); }
}

// Participant status for one event (vacancies/queue come with the event).
async function myEventStatus(req, res, next) {
  try {
    const event = await Event.findOne({ code: req.params.code }).lean();
    if (!event) return res.status(404).json({ message: `Event ${req.params.code} not found` });
    const entry = await Entry.findOne({
      event: event._id, 'roster.user': req.user._id,
      status: { $in: ['confirmed', 'waiting'] }
    }).lean();
    const team = await Team.findOne({ event: event._id, members: req.user._id }).lean();
    const counts = await svc.confirmedCounts(null, [req.user._id]);
    const used = counts.get(String(req.user._id)) || 0;
    res.json({
      eventCode: event.code,
      myStatus: entry ? entry.status : 'not entered',
      entry: entry ? entryJSON(entry) : null,
      teamId: team ? team._id : null,
      allowance: { used, remaining: remainingAllowance(used), limit: 3 }
    });
  } catch (error) { next(error); }
}

// ---- Teams ---------------------------------------------------------------
async function requireOpenCompetition(session, now, code) {
  const event = await Event.findOne({ code }, null, svc.opt(session));
  if (!event || event.status !== 'published') throw new HttpError(404, `Event ${code} not found`);
  if (event.format !== 'Competition') throw new HttpError(422, `${code} is a workshop; teams are for competitions`);
  if (deriveState(event, now) !== 'Open') {
    throw new HttpError(409, `Registration for ${code} is not open`);
  }
  return event;
}
async function loadTeam(session, teamId) {
  const team = await Team.findById(teamId, null, svc.opt(session));
  if (!team) throw new HttpError(404, 'Team not found');
  return team;
}
async function requireMembershipOpen(session, now, team) {
  const event = await Event.findById(team.event, null, svc.opt(session));
  if (!event || deriveState(event, now) !== 'Open') {
    throw new HttpError(409, `Registration for ${team.eventCode} is not open; membership cannot change`);
  }
  if (team.locked) throw new HttpError(409, 'Team roster is locked by an active entry');
  return event;
}

async function createTeam(req, res, next) {
  try {
    const now = await clock();
    const team = await svc.withTransaction(async (session) => {
      const event = await requireOpenCompetition(session, now, req.params.code);
      const existing = await Team.findOne(
        { event: event._id, members: req.user._id }, null, svc.opt(session));
      if (existing) throw new HttpError(409, `You already belong to a team in ${event.code}`);
      const created = new Team({
        event: event._id, eventCode: event.code, name: req.body.name,
        captain: req.user._id, members: [req.user._id]
      });
      await created.save(svc.opt(session));
      await svc.expireOtherInvitations(session, now, req.user._id, event._id, created._id);
      return created;
    });
    res.status(201).json({ team: await teamJSON(team), message: `Team ${team.name} formed for ${team.eventCode}` });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

async function myTeams(req, res, next) {
  try {
    const teams = await Team.find({ members: req.user._id }).sort({ eventCode: 1 });
    const now = await clock();
    const out = [];
    for (const team of teams) {
      const json = await teamJSON(team);
      const event = await Event.findById(team.event).lean();
      json.eventState = event ? deriveState(event, now) : null;
      out.push(json);
    }
    res.json({ teams: out, festivalNow: now });
  } catch (error) { next(error); }
}

async function invite(req, res, next) {
  try {
    const now = await clock();
    const invitation = await svc.withTransaction(async (session) => {
      const team = await loadTeam(session, req.params.teamId);
      if (String(team.captain) !== String(req.user._id)) {
        throw new HttpError(403, 'Only the captain may invite participants');
      }
      await requireMembershipOpen(session, now, team);
      if (team.members.length >= MAX_TEAM) throw new HttpError(409, `Team already has ${MAX_TEAM} members`);
      const recipient = await User.findOne({ email: req.body.email }, null, svc.opt(session));
      if (!recipient || recipient.role !== 'Participant') {
        throw new HttpError(404, 'No registered participant with that email');
      }
      if (team.members.some((id) => String(id) === String(recipient._id))) {
        throw new HttpError(409, 'That participant is already in this team');
      }
      const inAnother = await Team.findOne(
        { event: team.event, members: recipient._id }, null, svc.opt(session));
      if (inAnother) throw new HttpError(409, 'That participant already belongs to a team in this competition');
      const duplicate = await Invitation.findOne(
        { team: team._id, recipient: recipient._id, status: 'pending' }, null, svc.opt(session));
      if (duplicate) throw new HttpError(409, 'An outstanding invitation for that participant already exists');
      const created = new Invitation({
        team: team._id, teamName: team.name, event: team.event, eventCode: team.eventCode,
        sender: req.user._id, recipient: recipient._id, createdAtFestival: now
      });
      await created.save(svc.opt(session));
      await svc.notify(session, now, [recipient._id], {
        type: 'invitation',
        message: `You have been invited to join team ${team.name} for ${team.eventCode}.`,
        eventCode: team.eventCode, team: team._id, teamName: team.name
      });
      return created;
    });
    res.status(201).json({ invitation: invitationJSON(invitation, req.user._id), message: 'Invitation sent' });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

async function revokeInvitation(req, res, next) {
  try {
    const now = await clock();
    const invitation = await svc.withTransaction(async (session) => {
      const inv = await Invitation.findById(req.params.invitationId, null, svc.opt(session));
      if (!inv) throw new HttpError(404, 'Invitation not found');
      const team = await loadTeam(session, inv.team);
      if (String(team.captain) !== String(req.user._id)) {
        throw new HttpError(403, 'Only the captain may revoke an invitation');
      }
      if (inv.status !== 'pending') throw new HttpError(409, 'Only an outstanding invitation may be revoked');
      inv.status = 'revoked';
      inv.respondedAtFestival = now;
      await inv.save(svc.opt(session));
      await svc.notify(session, now, [inv.recipient], {
        type: 'invitation-revoked',
        message: `Your invitation to join team ${team.name} for ${team.eventCode} has been revoked.`,
        eventCode: team.eventCode, team: team._id, teamName: team.name
      });
      return inv;
    });
    res.json({ invitation: invitationJSON(invitation, req.user._id), message: 'Invitation revoked' });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

async function respondInvitation(req, res, next) {
  try {
    const now = await clock();
    const accept = req.path.endsWith('/accept');
    const invitation = await svc.withTransaction(async (session) => {
      const inv = await Invitation.findById(req.params.invitationId, null, svc.opt(session));
      if (!inv) throw new HttpError(404, 'Invitation not found');
      if (String(inv.recipient) !== String(req.user._id)) {
        throw new HttpError(403, 'Only the recipient may accept or decline this invitation');
      }
      if (inv.status !== 'pending') throw new HttpError(409, 'This invitation is no longer outstanding');
      const team = await loadTeam(session, inv.team);
      await requireMembershipOpen(session, now, team);
      if (accept) {
        if (team.members.length >= MAX_TEAM) throw new HttpError(409, `Team already has ${MAX_TEAM} members`);
        const inAnother = await Team.findOne(
          { event: team.event, members: req.user._id }, null, svc.opt(session));
        if (inAnother) throw new HttpError(409, 'You already belong to a team in this competition');
        team.members.push(req.user._id);
        await team.save(svc.opt(session));
        inv.status = 'accepted';
        await svc.expireOtherInvitations(session, now, req.user._id, team.event, team._id);
      } else {
        inv.status = 'declined';
      }
      inv.respondedAtFestival = now;
      await inv.save(svc.opt(session));
      await svc.notify(session, now, [team.captain], {
        type: accept ? 'invitation-accepted' : 'invitation-declined',
        message: `${req.user.name} has ${accept ? 'accepted' : 'declined'} the invitation to join team ${team.name} for ${team.eventCode}.`,
        eventCode: team.eventCode, team: team._id, teamName: team.name
      });
      return inv;
    });
    res.json({
      invitation: invitationJSON(invitation, req.user._id),
      message: accept ? 'Invitation accepted' : 'Invitation declined'
    });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

async function myInvitations(req, res, next) {
  try {
    const invitations = await Invitation.find({
      $or: [{ recipient: req.user._id }, { sender: req.user._id }]
    }).populate('sender', 'name email').populate('recipient', 'name email')
      .sort({ createdAtFestival: -1, createdAt: -1 }).lean();
    const mapped = invitations.map((i) => invitationJSON(i, req.user._id));
    res.json({
      received: mapped.filter((i) => i.direction === 'received'),
      sent: mapped.filter((i) => i.direction === 'sent'),
      invitations: mapped
    });
  } catch (error) { next(error); }
}

async function transferCaptaincy(req, res, next) {
  try {
    const now = await clock();
    const team = await svc.withTransaction(async (session) => {
      const t = await loadTeam(session, req.params.teamId);
      if (String(t.captain) !== String(req.user._id)) {
        throw new HttpError(403, 'Only the captain may transfer leadership');
      }
      await requireMembershipOpen(session, now, t);
      if (!t.members.some((id) => String(id) === String(req.body.memberId))) {
        throw new HttpError(422, 'Leadership may only be transferred to an accepted member');
      }
      t.captain = req.body.memberId;
      await t.save(svc.opt(session));
      return t;
    });
    res.json({ team: await teamJSON(team), message: 'Captaincy transferred' });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

async function leaveTeam(req, res, next) {
  try {
    const now = await clock();
    await svc.withTransaction(async (session) => {
      const team = await loadTeam(session, req.params.teamId);
      if (!team.members.some((id) => String(id) === String(req.user._id))) {
        throw new HttpError(403, 'You are not a member of this team');
      }
      await requireMembershipOpen(session, now, team);
      if (String(team.captain) === String(req.user._id) && team.members.length > 1) {
        throw new HttpError(409, 'The captain must first transfer leadership to another accepted member');
      }
      team.members = team.members.filter((id) => String(id) !== String(req.user._id));
      if (!team.members.length) {
        await Invitation.updateMany({ team: team._id, status: 'pending' },
          { status: 'expired', respondedAtFestival: now }, svc.opt(session));
        await Team.deleteOne({ _id: team._id }, svc.opt(session));
      } else {
        await team.save(svc.opt(session));
      }
    });
    res.json({ message: 'You have left the team' });
  } catch (error) { try { fail(res, error); } catch (e) { next(e); } }
}

// ---- Notices -------------------------------------------------------------
async function myNotices(req, res, next) {
  try {
    const notices = await Notice.find({ recipient: req.user._id })
      .sort({ createdAtFestival: -1, createdAt: -1 }).lean();
    res.json({ notices, unreadCount: notices.filter((n) => !n.read).length });
  } catch (error) { next(error); }
}
async function markNoticeRead(req, res, next) {
  try {
    const notice = await Notice.findOneAndUpdate(
      { _id: req.params.noticeId, recipient: req.user._id },
      { read: true }, { new: true }).lean();
    if (!notice) return res.status(404).json({ message: 'Notice not found' });
    const unreadCount = await Notice.countDocuments({ recipient: req.user._id, read: false });
    res.json({ notice, unreadCount });
  } catch (error) { next(error); }
}
async function markAllNoticesRead(req, res, next) {
  try {
    await Notice.updateMany({ recipient: req.user._id, read: false }, { read: true });
    res.json({ unreadCount: 0, message: 'All notices marked as read' });
  } catch (error) { next(error); }
}

// ---- Organizer inspection ------------------------------------------------
async function organizerEventEntries(req, res, next) {
  try {
    const now = await clock();
    const event = await Event.findOne({ code: req.params.code }).lean();
    if (!event) return res.status(404).json({ message: `Event ${req.params.code} not found` });
    if (String(event.organizer) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Organizers may inspect only their own events' });
    }
    const entries = await Entry.find({ event: event._id }).lean();
    const counts = await svc.confirmedCounts(null,
      entries.flatMap((e) => e.roster.map((m) => m.user)));
    const confirmed = entries.filter((e) => e.status === 'confirmed')
      .sort((a, b) => new Date(a.confirmedAt) - new Date(b.confirmedAt) || a.sequence - b.sequence);
    const waiting = sortWaiting(entries.filter((e) => e.status === 'waiting'));
    const others = entries.filter((e) => !['confirmed', 'waiting'].includes(e.status))
      .sort((a, b) => a.sequence - b.sequence);
    const decorate = (e, position) => ({
      ...entryJSON(e),
      queuePosition: position || null,
      blockingMembers: e.status === 'waiting'
        ? blockingMembers(e, counts).map((m) => ({
          id: m.user, name: m.name, email: m.email,
          confirmedEntries: counts.get(String(m.user)) || 0
        }))
        : []
    });
    res.json({
      event: {
        ...event, state: deriveState(event, now),
        occupancy: confirmed.length,
        vacancies: Math.max(0, event.capacity - confirmed.length),
        queueSize: waiting.length
      },
      entries: [
        ...confirmed.map((e) => decorate(e)),
        ...waiting.map((e, i) => decorate(e, i + 1)),
        ...others.map((e) => decorate(e))
      ],
      festivalNow: now
    });
  } catch (error) { next(error); }
}

module.exports = {
  enterWorkshop, enterTeam, withdraw, myEntries, myEventStatus,
  createTeam, myTeams, invite, revokeInvitation, respondInvitation,
  myInvitations, transferCaptaincy, leaveTeam,
  myNotices, markNoticeRead, markAllNoticesRead, organizerEventEntries
};
