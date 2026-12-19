const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const eventRoutes = require('./routes/eventRoutes');
const adminRoutes = require('./routes/adminRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const registrationRoutes = require('./routes/registrationRoutes');
const programRoutes = require('./routes/programRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
const allowedOrigins = [
  ...(process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((v) => v.trim()),
  // Deployed frontend; kept in code so a missed CLIENT_URL redeploy cannot block it.
  'https://p10-university-technology-festival-three.vercel.app',
];
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok', profileId: 'P10', timezone: 'Asia/Karachi', currency: 'PKR' }));
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/registration', registrationRoutes);
app.use('/api/program', programRoutes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
