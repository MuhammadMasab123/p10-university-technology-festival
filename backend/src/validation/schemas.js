const { z } = require('zod');

const email = z.string().trim().email('Enter a valid email').transform((v) => v.toLowerCase());
const password = z.string().min(8, 'Password must be at least 8 characters').max(128);
const name = z.string().trim().min(2).max(100);
const university = z.string().trim().min(2).max(160);
const academicDivision = z.enum(['A', 'B', 'C'], { message: 'Academic division must be A, B or C' });

const registerSchema = z.object({ name, email, password, university, academicDivision }).strict();
const loginSchema = z.object({ email, password: z.string().min(1) }).strict();
// My Profile: name and university only. Strict mode rejects role, email and
// academic division changes.
const profileSchema = z.object({ name, university }).strict();
const adminCreateUserSchema = z.object({
  name, email, password, university,
  academicDivision: academicDivision.optional().default('A'),
  role: z.enum(['Organizer', 'Judge'])
}).strict();

const minuteDate = z.coerce.date().refine(
  (d) => d.getSeconds() === 0 && d.getMilliseconds() === 0,
  { message: 'Use one-minute precision (no seconds)' }
);

const eventFields = {

  code: z.string().trim().regex(/^[A-Z0-9]+$/, 'Code must contain only uppercase English letters and digits'),
  title: z.string().trim().min(1, 'Title must not be blank').max(160),
  description: z.string().trim().min(1, 'Description must not be blank').max(3000),
  format: z.enum(['Workshop', 'Competition']),
  capacity: z.coerce.number().int('Capacity must be a whole number').min(1).max(26, 'Maximum capacity is 26 entries'),
  entryFee: z.coerce.number().int('Entry fee must be in whole rupees').min(0).max(4500, 'Maximum fee is PKR 4,500 per entry'),
  openingAt: minuteDate,
  closingAt: minuteDate
};
const openingBeforeClosing = (data) => data.openingAt < data.closingAt;
const openingBeforeClosingError = {
  message: 'Opening time must be before closing time', path: ['closingAt']
};
const eventSchema = z.object(eventFields).strict()
  .refine(openingBeforeClosing, openingBeforeClosingError);
// Edit payload: code is immutable, so it is not accepted here.
const { code: _code, ...updateFields } = eventFields;
const eventUpdateSchema = z.object(updateFields).strict()
  .refine(openingBeforeClosing, openingBeforeClosingError);

const settingsSchema = z.object({
  festivalTitle: z.string().trim().min(1).max(160),
  firstDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'First date must be YYYY-MM-DD'),
  clock: minuteDate.optional()
}).strict();

const advanceClockSchema = z.object({ clock: minuteDate }).strict();

const teamSchema = z.object({ name: z.string().trim().min(1).max(80) }).strict();
const inviteSchema = z.object({ email }).strict();
const withdrawSchema = z.object({ reason: z.string().trim().max(500).optional() }).strict();
const transferSchema = z.object({ memberId: z.string().min(1) }).strict();
const entrySchema = z.object({ idempotencyKey: z.string().trim().max(120).optional() }).strict();

module.exports = {
  registerSchema, loginSchema, profileSchema, adminCreateUserSchema,
  eventSchema, eventUpdateSchema, settingsSchema, advanceClockSchema,
  teamSchema, inviteSchema, withdrawSchema, transferSchema, entrySchema
};
