const express = require('express');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { settingsSchema, advanceClockSchema } = require('../validation/schemas');
const controller = require('../controllers/settingsController');

const router = express.Router();
router.get('/', controller.getPublicSettings);
router.put('/', protect, authorize('Administrator'), validate(settingsSchema), controller.updateSettings);
router.post('/advance-clock', protect, authorize('Administrator'), validate(advanceClockSchema), controller.advanceClock);
module.exports = router;
