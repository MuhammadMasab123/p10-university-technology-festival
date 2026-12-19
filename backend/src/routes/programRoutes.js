const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const p = require('../controllers/programController');
const f = require('../controllers/financeController');

const router = express.Router();

// Public program, venues and results.
router.get('/', p.getProgram);
router.get('/venues', p.listVenues);
router.get('/results', p.listResults);
router.get('/results/:code', p.getResults);

// Administrator: venues, payments, refunds, reports, cancellation, appeals, audit.
router.post('/venues', protect, authorize('Administrator'), p.createVenue);
router.put('/venues/:code', protect, authorize('Administrator'), p.updateVenue);
router.get('/admin/payments', protect, authorize('Administrator'), f.adminPayments);
router.post('/admin/payments/:id/verify', protect, authorize('Administrator'), f.verifyPayment);
router.post('/admin/payments/:id/reject', protect, authorize('Administrator'), f.rejectPayment);
router.post('/admin/invoices/:invoiceId/refunds', protect, authorize('Administrator'), f.postRefund);
router.get('/admin/statement', protect, authorize('Administrator'), f.adminStatement);
router.get('/admin/reports', protect, authorize('Administrator'), f.adminReports);
router.post('/admin/events/:code/cancel', protect, authorize('Administrator'), p.cancelEvent);
router.get('/admin/appeals', protect, authorize('Administrator'), p.adminAppeals);
router.post('/admin/appeals/:id/rule', protect, authorize('Administrator'), p.ruleAppeal);
router.get('/admin/audit', protect, authorize('Administrator'), f.adminAudit);

// Organizer (event owner enforced in controllers; allocation read also admin).
router.get('/events/:code/allocation', protect, authorize('Organizer', 'Administrator'), p.getAllocation);
router.put('/events/:code/allocation', protect, authorize('Organizer'), p.putAllocation);
router.post('/events/:code/judges', protect, authorize('Organizer'), p.postJudges);
router.post('/events/:code/attendance/open', protect, authorize('Organizer'), p.openAttendance);
router.get('/events/:code/attendance', protect, authorize('Organizer'), p.getAttendance);
router.put('/events/:code/attendance', protect, authorize('Organizer'), p.putAttendance);
router.post('/events/:code/attendance/finalize', protect, authorize('Organizer'), p.finalizeAttendance);
router.post('/events/:code/publish-results', protect, authorize('Organizer'), p.publishResults);

// Participant.
router.get('/my-sessions', protect, authorize('Participant'), p.mySessions);
router.get('/my-statements', protect, authorize('Participant'), f.myStatements);
router.post('/entries/:entryId/payments', protect, authorize('Participant'), f.postPayment);
router.post('/events/:code/appeals', protect, authorize('Participant'), p.postAppeal);
router.get('/my-appeals', protect, authorize('Participant'), p.myAppeals);

// Judge.
router.get('/judge/competitions', protect, authorize('Judge'), p.judgeCompetitions);
router.put('/judge/evaluations/:entryId', protect, authorize('Judge'), p.putEvaluation);

module.exports = router;
