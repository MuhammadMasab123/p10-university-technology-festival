const express = require('express');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { adminCreateUserSchema } = require('../validation/schemas');
const controller = require('../controllers/adminController');

const router = express.Router();
router.use(protect, authorize('Administrator'));
router.get('/users', controller.listUsers);
router.post('/users', validate(adminCreateUserSchema), controller.createManagedUser);
router.get('/stats', controller.stats);
module.exports = router;
