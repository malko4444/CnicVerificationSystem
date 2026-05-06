'use strict';

const User = require('../models/User');
const { sendTicketEmail } = require('../services/emailService');

// GET /api/settings/email
async function getEmailConfig(req, res) {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) return res.status(404).json({ detail: 'User not found.' });
    const cfg = user.smtp_config || {};
    return res.json({
      host:       cfg.host       || 'smtp.gmail.com',
      port:       cfg.port       || 587,
      user:       cfg.user       || '',
      pass:       cfg.pass       ? '••••••••••••••••' : '',
      from_name:  cfg.from_name  || '',
      configured: cfg.configured || false,
    });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

// PUT /api/settings/email
async function saveEmailConfig(req, res) {
  const { host, port, user: smtpUser, pass, from_name } = req.body || {};

  if (!smtpUser || !smtpUser.includes('@'))
    return res.status(400).json({ detail: 'A valid Gmail/SMTP address is required.' });

  try {
    const updateFields = {
      'smtp_config.host':      host      || 'smtp.gmail.com',
      'smtp_config.port':      port      || 587,
      'smtp_config.user':      smtpUser.trim(),
      'smtp_config.from_name': (from_name || '').trim(),
      'smtp_config.configured': true,
    };

    // Only update password if a real value was submitted (not the masked placeholder)
    if (pass && pass !== '••••••••••••••••') {
      updateFields['smtp_config.pass'] = pass.replace(/\s/g, '');
    }

    await User.findByIdAndUpdate(req.user.id, { $set: updateFields });
    return res.json({ saved: true, message: 'Email configuration saved.' });
  } catch (err) {
    return res.status(500).json({ detail: err.message });
  }
}

// POST /api/settings/email/test
async function testEmailConfig(req, res) {
  const { to } = req.body || {};
  if (!to || !to.includes('@'))
    return res.status(400).json({ detail: 'Provide a valid recipient email.' });

  try {
    const userDoc = await User.findById(req.user.id).select('+smtp_config.pass').lean();
    const cfg = userDoc?.smtp_config;

    if (!cfg?.configured || !cfg?.user || !cfg?.pass)
      return res.status(400).json({ detail: 'Email not configured yet. Save your settings first.' });

    const smtpConfig = {
      host:     cfg.host || 'smtp.gmail.com',
      port:     cfg.port || 587,
      user:     cfg.user,
      pass:     cfg.pass,
      fromName: cfg.from_name || userDoc.organization_name || 'CNIC VerificationPro',
    };

    // Send a simple test HTML email
    const testHtml = `
      <!DOCTYPE html><html><body style="font-family:Arial,sans-serif;max-width:480px;margin:40px auto;padding:20px">
      <div style="background:#0a2e1c;border-radius:12px;padding:24px;text-align:center">
        <h2 style="color:#a3e635;margin:0 0 8px">✅ Email configured!</h2>
        <p style="color:#ffffff;margin:0;font-size:14px">Your CNIC VerificationPro email is working correctly.</p>
      </div>
      <p style="color:#6b7280;font-size:13px;margin-top:20px;text-align:center">
        Sent from <strong>${smtpConfig.user}</strong> via CNIC VerificationPro
      </p></body></html>`;

    await sendTicketEmail({
      to,
      toName: 'Test Recipient',
      citizen:  { cnic: '0000000000000', name: 'Test User', father_name: '' },
      event:    { event_name: 'Email Configuration Test', event_date: new Date().toISOString(), location: '' },
      qrCode:   'TEST-QR-CODE',
      qrImageBase64: '',
      expiresAt: new Date(Date.now() + 3600000),
      scanned: false,
      smtpConfig,
      overrideHtml: testHtml,
    });

    return res.json({ sent: true, message: `Test email sent to ${to}` });
  } catch (err) {
    console.error('testEmailConfig error:', err.message);
    return res.status(500).json({ detail: `Failed: ${err.message}` });
  }
}

module.exports = { getEmailConfig, saveEmailConfig, testEmailConfig };
