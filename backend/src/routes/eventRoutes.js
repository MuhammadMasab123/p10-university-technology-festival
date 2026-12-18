const express = require('express');
const validate = require('../middleware/validate');
const { protect, authorize, optionalAuth } = require('../middleware/auth');
const { eventSchema, eventUpdateSchema } = require('../validation/schemas');
const controller = require('../controllers/eventController');

const router = express.Router();
router.get('/', controller.listPublished);
router.get('/home', controller.homeSummary);
router.get('/mine', protect, authorize('Organizer'), controller.listMine);
router.get('/admin/all', protect, authorize('Administrator'), controller.listAll);
router.get('/:code', optionalAuth, controller.getByCode);
router.post('/', protect, authorize('Organizer'), validate(eventSchema), controller.createEvent);
router.put('/:code', protect, authorize('Organizer'), validate(eventUpdateSchema), controller.updateEvent);
router.patch('/:code/publish', protect, authorize('Organizer'), controller.setPublication);
router.patch('/:code/unpublish', protect, authorize('Organizer'), controller.setPublication);
module.exports = router;
