const express = require('express');
const router = express.Router();

const { upload } = require('../middleware/upload');
const { requireAuth, requireSuperAdmin } = require('../middleware/auth');

const cnic = require('../controllers/cnicController');
const qr = require('../controllers/qrController');
const system = require('../controllers/systemController');
const auth = require('../controllers/authController');
const event = require('../controllers/eventController');
const email = require('../controllers/emailController');
const settings = require('../controllers/settingsController');

// ─── Public: health + auth ────────────────────────────────────────────────────
router.get('/', system.home);
router.get('/health', system.health);

router.post('/api/auth/signup', auth.signup);
router.post('/api/auth/login', auth.login);
router.post('/api/auth/logout', auth.logout);
router.get('/api/auth/me', requireAuth, auth.me);

// ─── CNIC (protected) ─────────────────────────────────────────────────────────
router.post('/upload-cnic', requireAuth, upload.single('file'), cnic.uploadCnic);
router.get('/api/citizens', requireAuth, cnic.listCitizens);
router.get('/api/citizen-status/:cnic', requireAuth, cnic.citizenStatus);
router.post('/api/citizens/bulk', requireAuth, cnic.bulkCreateCitizens);
router.post('/api/citizens', requireAuth, cnic.createCitizen);
router.put('/api/citizens/:cnic', requireAuth, cnic.updateCitizenProfile);

// ─── QR (protected) ───────────────────────────────────────────────────────────
router.post('/generate-qr', requireAuth, qr.generateQr);
router.post('/generate-offline-qr', requireAuth, qr.generateOfflineQr);
router.post('/verify-qr', requireAuth, qr.verifyQr);
router.get('/api/qr-status/:qr_code', requireAuth, qr.qrStatus);
router.get('/api/qr-codes/:cnic', requireAuth, qr.listQrCodesForCitizen);
router.post('/decode-qr-image', requireAuth, upload.single('file'), qr.decodeQrImage);

// ─── Events (protected) ───────────────────────────────────────────────────────
router.get('/api/events', requireAuth, event.listEvents);
router.get('/api/events/:event_id', requireAuth, event.getEvent);
router.get('/api/events/:event_id/registrations', requireAuth, event.getEventRegistrations);
router.post('/api/events', requireAuth, event.createEvent);
router.put('/api/events/:event_id', requireAuth, event.updateEvent);
router.delete('/api/events/:event_id', requireAuth, event.deleteEvent);
router.post('/api/events/:event_id/register', requireAuth, event.registerCnicForEvent);
router.delete('/api/events/:event_id/register/:attendee_cnic', requireAuth, event.unregisterCnicFromEvent);
router.post('/api/events/:event_id/issue-ticket', requireAuth, event.issueTicket);

// ─── Email / ticket delivery (protected) ──────────────────────────────────────
router.post('/api/events/:event_id/bulk-issue-tickets', requireAuth, email.bulkIssueTickets);
router.post('/api/send-ticket-email', requireAuth, email.sendSingleTicketEmail);

// ─── Settings (protected) ─────────────────────────────────────────────────────
router.get('/api/settings/email', requireAuth, settings.getEmailConfig);
router.put('/api/settings/email', requireAuth, settings.saveEmailConfig);
router.post('/api/settings/email/test', requireAuth, settings.testEmailConfig);

// ─── System / maintenance (super admin only) ──────────────────────────────────
router.post('/sync-offline-data', requireAuth, qr.syncOfflineData);
router.delete('/api/cleanup-expired-qr', requireAuth, requireSuperAdmin, qr.cleanupExpired);
router.get('/api/verification-logs', requireAuth, system.verificationLogs);
router.get('/api/dashboard-stats', requireAuth, system.dashboardStats);

module.exports = router;
