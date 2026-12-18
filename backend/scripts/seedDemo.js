require('dotenv').config();
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const Event = require('../src/models/Event');
const FestivalSettings = require('../src/models/FestivalSettings');
const {
  karachiDateKey, addDaysToDateKey, karachiDateTime, deriveState,
  violatesPublicationConstraint
} = require('../src/utils/festivalRules');

// Seeds the submission demo: configured festival, administrator, two
// organizers, and eight published events covering both formats and all
// three states, with the clock at least seven days before the festival.
// Passwords come from environment variables; set them yourself and submit
// the test access privately. Re-running updates by email/code, no duplicates.
function requiredEnv(name) {
  if (!process.env[name]) throw new Error(`${name} must be set in backend/.env before seeding`);
  return process.env[name];
}

async function upsertUser({ name, email, password, university, academicDivision, role }) {
  let user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    user = await User.create({ name, email, password, university, academicDivision, role });
    console.log(`${role} created: ${email}`);
  } else {
    user.name = name; user.university = university;
    user.academicDivision = academicDivision; user.role = role;
    user.password = password;
    await user.save();
    console.log(`${role} updated: ${email}`);
  }
  return user;
}

async function seed() {
  const adminPassword = requiredEnv('ADMIN_PASSWORD');
  const organizer1Password = requiredEnv('ORGANIZER1_PASSWORD');
  const organizer2Password = requiredEnv('ORGANIZER2_PASSWORD');
  await connectDB();

  const todayKey = karachiDateKey(new Date());
  const firstDate = process.env.FESTIVAL_FIRST_DATE || addDaysToDateKey(todayKey, 21);
  // Clock ten days before the festival (at least seven days, as required).
  const clock = karachiDateTime(addDaysToDateKey(firstDate, -10), 9, 0);

  let settings = await FestivalSettings.findOne({ singletonKey: 'P10' });
  if (settings && settings.datesLocked && settings.firstDate !== firstDate) {
    throw new Error(
      `Festival dates are locked to ${settings.firstDate}; set FESTIVAL_FIRST_DATE=${settings.firstDate} or use a fresh database`
    );
  }
  if (!settings) settings = new FestivalSettings({ firstDate, clock });
  settings.festivalTitle = process.env.FESTIVAL_TITLE || 'University Technology Festival';
  settings.firstDate = firstDate;
  if (!settings.clockInitialized || clock > settings.clock) settings.clock = clock;
  settings.clockInitialized = true;
  settings.datesLocked = true; // seeded events are published
  await settings.save();
  console.log(`Festival configured: first date ${firstDate}, clock ${settings.clock.toISOString()}`);

  await upsertUser({
    name: process.env.ADMIN_NAME || 'Festival Administrator',
    email: process.env.ADMIN_EMAIL || 'admin@p10festival.edu',
    password: adminPassword,
    university: process.env.ADMIN_UNIVERSITY || 'University Technology Festival',
    academicDivision: 'A', role: 'Administrator'
  });
  const organizer1 = await upsertUser({
    name: process.env.ORGANIZER1_NAME || 'Organizer One',
    email: process.env.ORGANIZER1_EMAIL || 'organizer1@p10festival.edu',
    password: organizer1Password,
    university: process.env.ORGANIZER1_UNIVERSITY || 'COMSATS University Abbottabad',
    academicDivision: 'A', role: 'Organizer'
  });
  const organizer2 = await upsertUser({
    name: process.env.ORGANIZER2_NAME || 'Organizer Two',
    email: process.env.ORGANIZER2_EMAIL || 'organizer2@p10festival.edu',
    password: organizer2Password,
    university: process.env.ORGANIZER2_UNIVERSITY || 'COMSATS University Abbottabad',
    academicDivision: 'B', role: 'Organizer'
  });

  const day = (offset, hour = 9, minute = 0) =>
    karachiDateTime(addDaysToDateKey(firstDate, offset), hour, minute);
  // All closing times are before 00:00 Karachi on the first festival date.
  const demoEvents = [
    { code: 'ROBO1', title: 'Robotics Challenge', format: 'Competition', capacity: 20, entryFee: 1000, openingAt: day(-12), closingAt: day(-11), organizer: organizer1._id, description: 'Build and program a robot to complete the festival course. One entry is a competition team.' },
    { code: 'WEBW1', title: 'Web Development Workshop', format: 'Workshop', capacity: 26, entryFee: 500, openingAt: day(-11), closingAt: day(-10, 8), organizer: organizer2._id, description: 'Hands-on modern web development workshop. One entry is a workshop attendee.' },
    { code: 'HACK2', title: 'Hackathon Sprint', format: 'Competition', capacity: 26, entryFee: 1000, openingAt: day(-10, 8), closingAt: day(-9), organizer: organizer1._id, description: 'Team hackathon with a surprise problem statement. One entry is a competition team.' },
    { code: 'AIW2', title: 'Applied AI Workshop', format: 'Workshop', capacity: 20, entryFee: 0, openingAt: day(-10, 8, 30), closingAt: day(-8), organizer: organizer2._id, description: 'Practical machine learning workshop with guided labs. One entry is a workshop attendee.' },
    { code: 'CODE3', title: 'Speed Coding Competition', format: 'Competition', capacity: 26, entryFee: 1000, openingAt: day(-9), closingAt: day(-7), organizer: organizer2._id, description: 'Fast-paced algorithmic coding contest. One entry is a competition team.' },
    { code: 'CYBW3', title: 'Cybersecurity Workshop', format: 'Workshop', capacity: 15, entryFee: 1500, openingAt: day(-6), closingAt: day(-5), organizer: organizer1._id, description: 'Defensive security workshop with capture-the-flag exercises. One entry is a workshop attendee.' },
    { code: 'GAME4', title: 'Game Development Competition', format: 'Competition', capacity: 18, entryFee: 2000, openingAt: day(-5), closingAt: day(-4), organizer: organizer2._id, description: 'Build a playable game during the festival. One entry is a competition team.' },
    { code: 'DATA4', title: 'Data Science Workshop', format: 'Workshop', capacity: 24, entryFee: 500, openingAt: day(-4), closingAt: day(-3), organizer: organizer1._id, description: 'Data analysis and visualization workshop. One entry is a workshop attendee.' }
  ];

  for (const data of demoEvents) {
    const candidate = { ...data, status: 'published' };
    const others = demoEvents.filter((e) => e.code !== data.code)
      .map((e) => ({ ...e, status: 'published' }));
    if (violatesPublicationConstraint(candidate, others)) {
      throw new Error(`Seed event ${data.code} would violate the publication constraint`);
    }
    await Event.findOneAndUpdate(
      { code: data.code },
      { $set: { ...data, status: 'published', publishedAt: settings.clock } },
      { upsert: true, runValidators: true }
    );
    console.log(`Published ${data.code} (${data.format}, ${deriveState(candidate, settings.clock)})`);
  }
  console.log('Demo seed complete. Submit test access privately; keep passwords out of GitHub.');
  process.exit(0);
}

seed().catch((error) => { console.error(error.message || error); process.exit(1); });
