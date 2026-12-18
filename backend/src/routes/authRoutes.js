const express = require('express');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { registerSchema, loginSchema, profileSchema } = require('../validation/schemas');
const controller = require('../controllers/authController');

const router = express.Router();
router.post('/register', validate(registerSchema), controller.register);
router.post('/login', validate(loginSchema), controller.login);
router.get('/me', protect, controller.me);
router.patch('/profile', protect, authorize('Participant'), validate(profileSchema), controller.updateProfile);
module.exports = router;
