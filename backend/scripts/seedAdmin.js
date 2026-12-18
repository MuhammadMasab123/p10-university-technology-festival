require('dotenv').config();
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const { getSettings } = require('../src/utils/festivalClock');

async function seed() {
  await connectDB();
  await getSettings();
  const email = (process.env.ADMIN_EMAIL || 'admin@p10festival.edu').toLowerCase();
  let admin = await User.findOne({ email });
  if (!admin) {
    admin = await User.create({
      name: process.env.ADMIN_NAME || 'Festival Administrator',
      email,
      password: process.env.ADMIN_PASSWORD || 'ChangeMe123!',
      university: process.env.ADMIN_UNIVERSITY || 'University Technology Festival',
      role: 'Administrator'
    });
    console.log(`Administrator created: ${email}`);
  } else {
    console.log(`Administrator already exists: ${email}`);
  }
  process.exit(0);
}

seed().catch((error) => { console.error(error); process.exit(1); });
