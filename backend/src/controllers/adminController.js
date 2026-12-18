const User = require('../models/User');
const Event = require('../models/Event');
const { getSettings } = require('../utils/festivalClock');
const { deriveState } = require('../utils/festivalRules');

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function listUsers(req, res, next) {
  try {
    const query = {};
    if (req.query.role) query.role = req.query.role;
    if (req.query.search) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      query.$or = [{ name: regex }, { email: regex }];
    }
    const users = await User.find(query).sort({ createdAt: -1 });
    res.json({ users: users.map((user) => user.toSafeJSON()) });
  } catch (error) { next(error); }
}

async function createManagedUser(req, res, next) {
  try {
    const existing = await User.findOne({ email: req.body.email });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const user = await User.create(req.body);
    res.status(201).json({ user: user.toSafeJSON(), message: `${user.role} account created` });
  } catch (error) { next(error); }
}

async function stats(req, res, next) {
  try {
    const settings = await getSettings();
    const clock = new Date(settings.clock);
    const [users, events] = await Promise.all([User.find({}).lean(), Event.find({}).lean()]);
    const usersByRole = { Participant: 0, Organizer: 0, Administrator: 0, Judge: 0 };
    users.forEach((u) => { usersByRole[u.role] = (usersByRole[u.role] || 0) + 1; });
    const eventsByState = { Draft: 0, Upcoming: 0, Open: 0, Closed: 0 };
    events.forEach((e) => { eventsByState[deriveState(e, clock)] += 1; });
    res.json({
      totalUsers: users.length,
      totalEvents: events.length,
      totalPublished: events.filter((e) => e.status === 'published').length,
      usersByRole, eventsByState, festivalNow: clock
    });
  } catch (error) { next(error); }
}

module.exports = { listUsers, createManagedUser, stats };
