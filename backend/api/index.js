const app = require('../src/app');
const connectDB = require('../src/config/db');

module.exports = async (req, res) => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    return res.status(500).json({ message: 'JWT_SECRET must be set and at least 32 characters' });
  }
  try {
    await connectDB();
  } catch (error) {
    return res.status(500).json({ message: 'Database connection failed' });
  }
  return app(req, res);
};
