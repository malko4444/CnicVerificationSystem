'use strict';
const express = require('express');
const router = express.Router();

const { upload } = require('../middleware/upload');
const { requireAuth, requireSuperAdmin } = require('../middleware/auth');
const { enforcePlanLimit, enforceEventLimit } = require('../middleware/planEnforcement');

const cnic    = require('../controllers/cnicController');
const qr      = require('../controllers/qrController');
const system  = require('../controllers/systemController');
const auth    = require('../controllers/authController');
const event   = require('../controllers/eventController');
const email   = require('../controllers/emailController');
const settings = require('../controllers/settingsController');
const vendor  = require('../controllers/vendorController');
const billing = require('../controllers/billingController');

// Public: health + auth
router.get('/',                  system.home);
router.get('/health',            system.health);
router.post('/api/auth/signup',  auth.signup);
router.post('/api/auth/login',   auth.login);
router.post('/api/auth/logout',  auth.logout);
router.get('/api/auth/me',       requireAuth, auth.me);

// Billing — public
router.get('/api/billing/plans', billing.listPlans);

// Billing — authenticated
router.get('/api/billing/status',            requireAuth, billing.billingStatus);
router.post('/api/billing/subscribe-intent', requireAuth, billing.createSubscriptionIntent);
router.post('/api/billing/activate-plan',    requireAuth, billing.activatePlan);
router.post('/api/billing/checkout',         requireAuth, billing.createCheckout);
router.post('/api/billing/portal',           requireAuth, billing.createPortal);

// CNIC (protected + plan enforced)
router.post('/upload-cnic',         requireAuth, enforcePlanLimit('citizens_per_month', 'citizens_this_month'), upload.single('file'), cnic.uploadCnic);
router.get('/api/citizens',         requireAuth, cnic.listCitizens);
router.get('/api/citizen-status/:cnic', requireAuth, cnic.citizenStatus);
router.post('/api/citizens/bulk',   requireAuth, enforcePlanLimit('citizens_per_month', 'citizens_this_month'), cnic.bulkCreateCitizens);
router.post('/api/citizens',        requireAuth, enforcePlanLimit('citizens_per_month', 'citizens_this_month'), cnic.createCitizen);
router.put('/api/citizens/:cnic',   requireAuth, cnic.updateCitizenProfile);

// QR (protected + plan enforced)
router.post('/generate-qr',         requireAuth, enforcePlanLimit('qr_per_month', 'qr_generated_this_month'), qr.generateQr);
router.post('/generate-offline-qr', requireAuth, enforcePlanLimit('qr_per_month', 'qr_generated_this_month'), qr.generateOfflineQr);
router.post('/verify-qr',           requireAuth, qr.verifyQr);
router.get('/api/qr-status/:qr_code',   requireAuth, qr.qrStatus);
router.get('/api/qr-codes/:cnic',       requireAuth, qr.listQrCodesForCitizen);
router.post('/decode-qr-image',         requireAuth, upload.single('file'), qr.decodeQrImage);

// Events (protected + plan enforced)
router.get('/api/events',                             requireAuth, event.listEvents);
router.get('/api/events/:event_id',                   requireAuth, event.getEvent);
router.get('/api/events/:event_id/registrations',     requireAuth, event.getEventRegistrations);
router.post('/api/events',                            requireAuth, enforceEventLimit, event.createEvent);
router.put('/api/events/:event_id',                   requireAuth, event.updateEvent);
router.delete('/api/events/:event_id',                requireAuth, event.deleteEvent);
router.post('/api/events/:event_id/register',         requireAuth, event.registerCnicForEvent);
router.delete('/api/events/:event_id/register/:attendee_cnic', requireAuth, event.unregisterCnicFromEvent);
router.post('/api/events/:event_id/issue-ticket',     requireAuth, event.issueTicket);

// Email / ticket delivery
router.post('/api/events/:event_id/bulk-issue-tickets', requireAuth, email.bulkIssueTickets);
router.post('/api/send-ticket-email',                   requireAuth, email.sendSingleTicketEmail);

// Settings
router.get('/api/settings/email',       requireAuth, settings.getEmailConfig);
router.put('/api/settings/email',       requireAuth, settings.saveEmailConfig);
router.post('/api/settings/email/test', requireAuth, settings.testEmailConfig);

// Vendors
router.get('/api/vendors',               requireAuth, vendor.listVendors);
router.post('/api/register-vendor',      requireAuth, vendor.registerVendor);
router.put('/api/vendors/:vendor_id',    requireAuth, vendor.updateVendor);
router.delete('/api/vendors/:vendor_id', requireAuth, vendor.deleteVendor);

// System / maintenance
router.post('/sync-offline-data',        requireAuth, qr.syncOfflineData);
router.delete('/api/cleanup-expired-qr', requireAuth, requireSuperAdmin, qr.cleanupExpired);
router.get('/api/verification-logs',     requireAuth, system.verificationLogs);
router.get('/api/dashboard-stats',       requireAuth, system.dashboardStats);

module.exports = router;
