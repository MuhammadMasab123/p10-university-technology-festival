const FestivalSettings = require('../models/FestivalSettings');
const { karachiDateKey, addDaysToDateKey, truncateToMinute, festivalDates } = require('./festivalRules');

async function getSettings() {
  let settings = await FestivalSettings.findOne({ singletonKey: 'P10' });
  if (!settings) {
    const todayKey = karachiDateKey(new Date());
    settings = await FestivalSettings.create({
      firstDate: addDaysToDateKey(todayKey, 14),
      clock: truncateToMinute(new Date()),
      clockInitialized: false
    });
  }
  return settings;
}

async function getFestivalNow() {
  const settings = await getSettings();
  return new Date(settings.clock);
}

function publicSettings(settings) {
  return {
    profileId: settings.profileId,
    festivalTitle: settings.festivalTitle,
    firstDate: settings.firstDate,
    festivalDates: festivalDates(settings.firstDate),
    clock: settings.clock,
    clockInitialized: settings.clockInitialized,
    datesLocked: settings.datesLocked,
    timezone: settings.timezone,
    currency: settings.currency
  };
}

module.exports = { getSettings, getFestivalNow, publicSettings };
