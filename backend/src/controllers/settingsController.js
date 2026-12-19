const Event = require('../models/Event');
const { getSettings, publicSettings } = require('../utils/festivalClock');
const { validateEventWindow, isValidClockAdvance, karachiDateKey } = require('../utils/festivalRules');
const registration = require('../services/registrationService');

async function getPublicSettings(req, res, next) {
  try {
    const settings = await getSettings();
    res.json({ settings: publicSettings(settings), festivalNow: settings.clock });
  } catch (error) { next(error); }
}

// Configure festival title, first date, and (only before it is initialized)
// the initial festival clock.
async function updateSettings(req, res, next) {
  try {
    const settings = await getSettings();
    const { festivalTitle, firstDate, clock } = req.body;

    if (karachiDateKey(new Date(`${firstDate}T00:00:00Z`)) !== firstDate
      && Number.isNaN(Date.parse(`${firstDate}T00:00:00Z`))) {
      return res.status(422).json({ message: 'First date must be a real calendar date' });
    }
    const parsed = new Date(`${firstDate}T00:00:00Z`);
    if (parsed.toISOString().slice(0, 10) !== firstDate) {
      return res.status(422).json({ message: 'First date must be a real calendar date' });
    }

    if (settings.datesLocked && firstDate !== settings.firstDate) {
      return res.status(409).json({
        message: 'Festival dates are permanently locked because an event has been published'
      });
    }

    // Reject changes that invalidate existing events.
    if (firstDate !== settings.firstDate) {
      const events = await Event.find({}).lean();
      const invalid = events.find((e) => validateEventWindow(e.openingAt, e.closingAt, firstDate));
      if (invalid) {
        return res.status(409).json({
          message: `Changing the first festival date would invalidate event ${invalid.code}: ${validateEventWindow(invalid.openingAt, invalid.closingAt, firstDate)}`
        });
      }
    }

    if (clock) {
      if (settings.clockInitialized) {
        return res.status(409).json({
          message: 'The festival clock is already set; use Advance Clock to select a later date and time'
        });
      }
      settings.clock = clock;
      settings.clockInitialized = true;
    }
    settings.festivalTitle = festivalTitle;
    settings.firstDate = firstDate;
    await settings.save();
    res.json({ settings: publicSettings(settings), festivalNow: settings.clock, message: 'Festival settings saved' });
  } catch (error) { next(error); }
}

// The stored clock advances only when the administrator selects a later
// date and time.
async function advanceClock(req, res, next) {
  try {
    const settings = await getSettings();
    if (!isValidClockAdvance(settings.clock, req.body.clock)) {
      return res.status(409).json({
        message: 'Advance Clock requires a later date and time than the current festival clock, with one-minute precision'
      });
    }
    const newClock = new Date(req.body.clock);
    await registration.withTransaction(async (session) => {
      settings.clock = newClock;
      settings.clockInitialized = true;
      await settings.save(registration.opt(session));
      // Every closing time crossed takes effect: waiting entries and
      // outstanding invitations expire, waiting teams unlock.
      await registration.expireClosings(session, newClock);
      await registration.settle(session, newClock);
    });
    res.json({ settings: publicSettings(settings), festivalNow: settings.clock, message: 'Festival clock advanced' });
  } catch (error) { next(error); }
}

module.exports = { getPublicSettings, updateSettings, advanceClock };
