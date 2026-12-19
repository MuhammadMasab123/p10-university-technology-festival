const Event = require('../models/Event');
const { getSettings } = require('../utils/festivalClock');
const {
  deriveState, validateEventWindow, violatesPublicationConstraint,
  sortCatalog, nextDeadlines
} = require('../utils/festivalRules');

const registration = require('../services/registrationService');
const Entry = require('../models/Entry');

const CONSTRAINT_MESSAGE = 'Publication rejected: among published competitions with the same entry fee, at most two registration windows may be open at any one instant';

function serialize(event, clock, occ) {
  const obj = event.toObject ? event.toObject() : { ...event };
  const base = { ...obj, state: deriveState(obj, clock) };
  return occ ? registration.attachOccupancy(base, occ) : base;
}
async function withOccupancy(events, clock) {
  const occ = await registration.occupancy(null, events.map((e) => e._id));
  return events.map((e) => serialize(e, clock, occ));
}

async function publishedCompetitions(excludeId) {
  const query = { status: 'published', format: 'Competition' };
  if (excludeId) query._id = { $ne: excludeId };
  return Event.find(query).lean();
}

// Public catalog: published only, search + format + state together,
// default/explicit ordering, six results per page.
async function listPublished(req, res, next) {
  try {
    const settings = await getSettings();
    const clock = new Date(settings.clock);
    let events = await Event.find({ status: 'published' })
      .populate('organizer', 'name').lean();
    events = await withOccupancy(events, clock);

    const search = (req.query.search || '').trim().toLowerCase();
    if (search) events = events.filter((e) => e.title.toLowerCase().includes(search));
    if (req.query.format) events = events.filter((e) => e.format === req.query.format);
    if (req.query.state) events = events.filter((e) => e.state === req.query.state);

    events = sortCatalog(events, clock, req.query.sort || 'default');
    const total = events.length;
    const pageSize = 6;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, Number(req.query.page) || 1), totalPages);
    res.json({
      events: events.slice((page - 1) * pageSize, page * pageSize),
      total, page, pageSize, totalPages, festivalNow: clock
    });
  } catch (error) { next(error); }
}

// Home: total published events + next three registration deadlines.
async function homeSummary(req, res, next) {
  try {
    const settings = await getSettings();
    const clock = new Date(settings.clock);
    const published = await Event.find({ status: 'published' }).populate('organizer', 'name').lean();
    res.json({
      totalPublished: published.length,
      deadlines: await withOccupancy(nextDeadlines(published, clock, 3), clock),
      festivalNow: clock
    });
  } catch (error) { next(error); }
}

// Event Details by code. Drafts are visible only to owner and administrator.
async function getByCode(req, res, next) {
  try {
    const settings = await getSettings();
    const event = await Event.findOne({ code: req.params.code }).populate('organizer', 'name');
    if (!event) return res.status(404).json({ message: `Event ${req.params.code} not found` });
    if (event.status !== 'published') {
      const isOwner = req.user && event.organizer._id.toString() === req.user._id.toString();
      const isAdmin = req.user && req.user.role === 'Administrator';
      if (!isOwner && !isAdmin) {
        return res.status(403).json({ message: `Event ${event.code} is a draft and is not public` });
      }
    }
    const occ = await registration.occupancy(null, [event._id]);
    const serialized = serialize(event, new Date(settings.clock), occ);
    if (req.user && req.user.role === 'Participant') {
      const mine = await Entry.findOne({
        event: event._id, 'roster.user': req.user._id,
        status: { $in: ['confirmed', 'waiting'] }
      }).lean();
      serialized.myStatus = mine ? mine.status : 'not entered';
      serialized.myEntryId = mine ? mine._id : null;
    }
    res.json({ event: serialized, festivalNow: settings.clock });
  } catch (error) { next(error); }
}

async function listMine(req, res, next) {
  try {
    const settings = await getSettings();
    const clock = new Date(settings.clock);
    let events = await Event.find({ organizer: req.user._id }).lean();
    events = await withOccupancy(events, clock);
    const search = (req.query.search || '').trim().toLowerCase();
    if (search) {
      events = events.filter((e) =>
        e.title.toLowerCase().includes(search) || e.code.toLowerCase().includes(search));
    }
    const counts = { Draft: 0, Upcoming: 0, Open: 0, Closed: 0 };
    events.forEach((e) => { counts[e.state] += 1; });
    events.sort((a, b) => (new Date(a.closingAt) - new Date(b.closingAt))
      || (a.code < b.code ? -1 : 1));
    res.json({ events, counts, festivalNow: clock });
  } catch (error) { next(error); }
}

// Administrator may view every event, including drafts, but may not edit,
// publish or unpublish another organizer's event.
async function listAll(req, res, next) {
  try {
    const settings = await getSettings();
    const clock = new Date(settings.clock);
    const events = await Event.find({}).populate('organizer', 'name email').lean();
    res.json({
      events: (await withOccupancy(events, clock))
        .sort((a, b) => (a.code < b.code ? -1 : 1)),
      festivalNow: clock
    });
  } catch (error) { next(error); }
}

async function createEvent(req, res, next) {
  try {
    const settings = await getSettings();
    const windowError = validateEventWindow(req.body.openingAt, req.body.closingAt, settings.firstDate);
    if (windowError) return res.status(422).json({ message: windowError });
    const existing = await Event.findOne({ code: req.body.code });
    if (existing) return res.status(409).json({ message: `Event code ${req.body.code} already exists` });
    // New records are always drafts.
    const event = await Event.create({ ...req.body, status: 'draft', organizer: req.user._id });
    res.status(201).json({
      event: serialize(event, new Date(settings.clock)),
      message: `Event ${event.code} created as a draft`
    });
  } catch (error) { next(error); }
}

async function loadOwned(req, res) {
  const event = await Event.findOne({ code: req.params.code });
  if (!event) {
    res.status(404).json({ message: `Event ${req.params.code} not found` });
    return null;
  }
  if (event.organizer.toString() !== req.user._id.toString()) {
    res.status(403).json({ message: `Only the owner may manage event ${event.code}` });
    return null;
  }
  return event;
}

const EDITABLE_AFTER_OPEN = ['title', 'description'];
const ALL_FIELDS = ['title', 'description', 'format', 'capacity', 'entryFee', 'openingAt', 'closingAt'];

async function updateEvent(req, res, next) {
  try {
    const settings = await getSettings();
    const clock = new Date(settings.clock);
    const event = await loadOwned(req, res);
    if (!event) return;

    // After a published event opens, only title and description remain editable.
    if (event.status === 'published' && clock >= new Date(event.openingAt)) {
      const changed = ALL_FIELDS.filter((f) => !EDITABLE_AFTER_OPEN.includes(f)
        && String(req.body[f] instanceof Date ? req.body[f].toISOString() : req.body[f])
          !== String(event[f] instanceof Date ? event[f].toISOString() : event[f]));
      if (changed.length) {
        return res.status(409).json({
          message: `Event ${event.code} has opened; only title and description remain editable (rejected change to: ${changed.join(', ')})`
        });
      }
    }

    const windowError = validateEventWindow(req.body.openingAt, req.body.closingAt, settings.firstDate);
    if (windowError) return res.status(422).json({ message: windowError });

    // Validate the publication constraint before mutating, so a rejected edit
    // preserves the previously published record and all counts.
    if (event.status === 'published') {
      const candidate = { ...event.toObject(), ...req.body, status: 'published' };
      if (violatesPublicationConstraint(candidate, await publishedCompetitions(event._id))) {
        return res.status(409).json({ message: CONSTRAINT_MESSAGE });
      }
    }

    ALL_FIELDS.forEach((f) => { event[f] = req.body[f]; });
    await event.save();
    res.json({ event: serialize(event, clock), message: `Event ${event.code} saved` });
  } catch (error) { next(error); }
}

async function setPublication(req, res, next) {
  try {
    const settings = await getSettings();
    const clock = new Date(settings.clock);
    const event = await loadOwned(req, res);
    if (!event) return;
    const publish = req.path.endsWith('/publish');

    // Publication and unpublication are permitted only before opening.
    if (!(clock < new Date(event.openingAt))) {
      return res.status(409).json({
        message: `Event ${event.code} cannot be ${publish ? 'published' : 'unpublished'} at or after its opening time`
      });
    }
    if (publish) {
      const windowError = validateEventWindow(event.openingAt, event.closingAt, settings.firstDate);
      if (windowError) return res.status(422).json({ message: windowError });
      const candidate = { ...event.toObject(), status: 'published' };
      if (violatesPublicationConstraint(candidate, await publishedCompetitions(event._id))) {
        return res.status(409).json({ message: CONSTRAINT_MESSAGE });
      }
      event.status = 'published';
      event.publishedAt = clock;
      await event.save();
      // The first publication permanently locks the festival dates.
      if (!settings.datesLocked) {
        settings.datesLocked = true;
        await settings.save();
      }
    } else {
      // Unpublishing immediately releases its place in the constraint.
      event.status = 'draft';
      event.publishedAt = null;
      await event.save();
    }
    res.json({
      event: serialize(event, clock),
      message: `Event ${event.code} ${publish ? 'published' : 'unpublished'}`
    });
  } catch (error) { next(error); }
}

module.exports = {
  listPublished, homeSummary, getByCode, listMine, listAll,
  createEvent, updateEvent, setPublication
};
