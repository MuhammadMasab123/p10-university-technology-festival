const jwt = require('jsonwebtoken');
const User = require('../models/User');

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d'
  });
}

async function register(req, res, next) {
  try {
    const existing = await User.findOne({ email: req.body.email });
    if (existing) return res.status(409).json({ message: 'Email already registered' });
    const user = await User.create({ ...req.body, role: 'Participant' });
    res.status(201).json({ token: signToken(user), user: user.toSafeJSON() });
  } catch (error) { next(error); }
}

async function login(req, res, next) {
  try {
    const user = await User.findOne({ email: req.body.email }).select('+password');
    if (!user || !(await user.comparePassword(req.body.password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }
    res.json({ token: signToken(user), user: user.toSafeJSON() });
  } catch (error) { next(error); }
}

async function me(req, res) {
  res.json({ user: req.user.toSafeJSON() });
}

async function updateProfile(req, res, next) {
  try {
    req.user.name = req.body.name;
    req.user.university = req.body.university;
    await req.user.save();
    res.json({ user: req.user.toSafeJSON(), message: 'Profile updated' });
  } catch (error) { next(error); }
}

module.exports = { register, login, me, updateProfile };
