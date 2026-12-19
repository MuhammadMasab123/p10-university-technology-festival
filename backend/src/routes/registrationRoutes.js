const express = require('express');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const {
  teamSchema, inviteSchema, withdrawSchema, transferSchema, entrySchema
} = require('../validation/schemas');
const c = require('../controllers/registrationController');

const router = express.Router();
router.use(protect);
router.post('/events/:code/enter', authorize('Participant'), validate(entrySchema), c.enterWorkshop);
router.get('/events/:code/my-status', authorize('Participant'), c.myEventStatus);
router.get('/organizer/events/:code/entries', authorize('Organizer'), c.organizerEventEntries);
router.get('/my-entries', authorize('Participant'), c.myEntries);
router.post('/entries/:entryId/withdraw', authorize('Participant', 'Organizer'), validate(withdrawSchema), c.withdraw);
router.post('/events/:code/teams', authorize('Participant'), validate(teamSchema), c.createTeam);
router.get('/my-teams', authorize('Participant'), c.myTeams);
router.post('/teams/:teamId/enter', authorize('Participant'), validate(entrySchema), c.enterTeam);
router.post('/teams/:teamId/invitations', authorize('Participant'), validate(inviteSchema), c.invite);
router.post('/invitations/:invitationId/revoke', authorize('Participant'), c.revokeInvitation);
router.post('/invitations/:invitationId/accept', authorize('Participant'), c.respondInvitation);
router.post('/invitations/:invitationId/decline', authorize('Participant'), c.respondInvitation);
router.get('/my-invitations', authorize('Participant'), c.myInvitations);
router.post('/teams/:teamId/transfer-captaincy', authorize('Participant'), validate(transferSchema), c.transferCaptaincy);
router.post('/teams/:teamId/leave', authorize('Participant'), c.leaveTeam);
router.get('/my-notices', authorize('Participant', 'Organizer', 'Administrator', 'Judge'), c.myNotices);
router.patch('/my-notices/:noticeId/read', c.markNoticeRead);
router.patch('/my-notices/read-all', c.markAllNoticesRead);
module.exports = router;
