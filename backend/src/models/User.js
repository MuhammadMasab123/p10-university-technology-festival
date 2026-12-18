const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['Participant', 'Organizer', 'Administrator', 'Judge'];
const DIVISIONS = ['A', 'B', 'C'];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  university: { type: String, required: true, trim: true, maxlength: 160 },
  academicDivision: { type: String, enum: DIVISIONS, required: true, default: 'A' },
  role: { type: String, enum: ROLES, default: 'Participant', required: true }
}, { timestamps: true });

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    university: this.university,
    academicDivision: this.academicDivision,
    role: this.role,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
module.exports.DIVISIONS = DIVISIONS;
