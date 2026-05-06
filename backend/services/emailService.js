'use strict';

/**
 * Minimal SMTP sender using Node.js built-in net + tls modules.
 * Supports Gmail STARTTLS on port 587 with AUTH LOGIN.
 * No external dependencies required.
 */

const net = require('net');
const tls = require('tls');
const crypto = require('crypto');

// ─── SMTP client ─────────────────────────────────────────────────────────────

function b64enc(str) {
  return Buffer.from(str).toString('base64');
}

/**
 * Low-level SMTP conversation over an existing socket.
 * Returns a promise that resolves when QUIT completes.
 */
function smtpConversation(socket, { user, pass, from, to, rawMessage }) {
  return new Promise((resolve, reject) => {
    let buf = '';
    // Collect lines; onLine fires for each complete "final" response line
    const pending = [];

    function onData(data) {
      buf += data.toString();
      const parts = buf.split('\r\n');
      buf = parts.pop(); // keep incomplete last chunk
      for (const line of parts) {
        if (!line) continue;
        const isFinal = line[3] === ' '; // code + space = last line of response
        if (isFinal) {
          const resolve_fn = pending.shift();
          if (resolve_fn) resolve_fn(line);
        }
      }
    }

    socket.on('data', onData);
    socket.on('error', reject);
    socket.on('close', () => { if (pending.length) reject(new Error('Socket closed unexpectedly')); });

    // Expect one final response line
    function expect(description) {
      return new Promise((res, rej) => {
        pending.push((line) => {
          const code = parseInt(line.slice(0, 3), 10);
          if (code >= 400) rej(new Error(`${description} failed: ${line}`));
          else res(line);
        });
      });
    }

    function write(cmd) {
      socket.write(cmd + '\r\n');
    }

    async function run() {
      // 1. Greeting
      await expect('greeting');

      // 2. EHLO
      write('EHLO localhost');
      await expect('EHLO');

      // 3. STARTTLS
      write('STARTTLS');
      await expect('STARTTLS');

      // 4. Upgrade to TLS — stop listening on plain socket, wrap it
      socket.removeListener('data', onData);

      const tlsSock = tls.connect({
        socket,
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        servername: process.env.SMTP_HOST || 'smtp.gmail.com',
        rejectUnauthorized: false,
      });

      await new Promise((res, rej) => {
        tlsSock.on('secureConnect', res);
        tlsSock.on('error', rej);
      });

      // Switch to TLS socket
      tlsSock.on('data', onData);
      tlsSock.on('error', reject);

      // Re-assign write to use TLS socket
      const tlsWrite = (cmd) => tlsSock.write(cmd + '\r\n');

      // 5. EHLO again over TLS
      tlsWrite('EHLO localhost');
      await expect('EHLO/TLS');

      // 6. AUTH LOGIN
      tlsWrite('AUTH LOGIN');
      await expect('AUTH LOGIN prompt');

      // 7. Username
      tlsWrite(b64enc(user));
      await expect('AUTH username');

      // 8. Password (strip spaces from app password)
      tlsWrite(b64enc(pass.replace(/\s/g, '')));
      await expect('AUTH password');

      // 9. MAIL FROM
      tlsWrite(`MAIL FROM:<${from}>`);
      await expect('MAIL FROM');

      // 10. RCPT TO (support array or single)
      const recipients = Array.isArray(to) ? to : [to];
      for (const recipient of recipients) {
        tlsWrite(`RCPT TO:<${recipient}>`);
        await expect(`RCPT TO ${recipient}`);
      }

      // 11. DATA
      tlsWrite('DATA');
      await expect('DATA start');

      // 12. Send message body (escape lines starting with '.')
      const escaped = rawMessage.replace(/^\./gm, '..');
      tlsSock.write(escaped + '\r\n.\r\n');
      await expect('DATA end');

      // 13. QUIT
      tlsWrite('QUIT');
      tlsSock.destroy();
      resolve();
    }

    run().catch(reject);
  });
}

// ─── MIME builder ─────────────────────────────────────────────────────────────

/**
 * Build a multipart/related MIME message with HTML body and CID attachments.
 */
function buildMimeMessage({ from, fromName, to, toName, subject, html, cidAttachments = [] }) {
  const boundary = `==_RELATED_${crypto.randomBytes(8).toString('hex')}`;
  const lines = [];

  const fromHeader = fromName ? `"${fromName}" <${from}>` : from;
  const toHeader = toName ? `"${toName}" <${to}>` : to;

  lines.push(`From: ${fromHeader}`);
  lines.push(`To: ${toHeader}`);
  lines.push(`Subject: =?UTF-8?B?${b64enc(subject)}?=`);
  lines.push(`MIME-Version: 1.0`);
  lines.push(`Content-Type: multipart/related; boundary="${boundary}"`);
  lines.push('');

  // HTML part
  lines.push(`--${boundary}`);
  lines.push('Content-Type: text/html; charset=UTF-8');
  lines.push('Content-Transfer-Encoding: base64');
  lines.push('');
  lines.push(b64enc(html).match(/.{1,76}/g).join('\r\n'));

  // CID attachments (inline images)
  for (const att of cidAttachments) {
    const b64data = Buffer.isBuffer(att.content)
      ? att.content.toString('base64')
      : att.content;
    lines.push(`--${boundary}`);
    lines.push(`Content-Type: ${att.contentType || 'image/png'}`);
    lines.push('Content-Transfer-Encoding: base64');
    lines.push(`Content-ID: <${att.cid}>`);
    lines.push(`Content-Disposition: inline; filename="${att.filename}"`);
    lines.push('');
    lines.push(b64data.match(/.{1,76}/g).join('\r\n'));
  }

  lines.push(`--${boundary}--`);
  return lines.join('\r\n');
}

// ─── HTML email template ─────────────────────────────────────────────────────

function buildTicketHtml({ citizen, event, qrCode, expiresAt, scanned }) {
  const fmt = (d) => {
    try {
      return new Date(d).toLocaleString('en-PK', {
        year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
      });
    } catch { return String(d); }
  };
  const fmtDate = (d) => {
    try {
      return new Date(d).toLocaleDateString('en-PK', {
        year: 'numeric', month: 'short', day: 'numeric',
      });
    } catch { return String(d); }
  };

  const locationRow = event.location
    ? `<tr><td style="padding:5px 0;color:#6b7280;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;width:120px">Location</td><td style="padding:5px 0;color:#1f2937;font-size:14px">${event.location}</td></tr>`
    : '';

  const fatherRow = citizen.father_name
    ? `<tr><td style="padding:5px 0;color:#6b7280;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;width:120px">Father's Name</td><td style="padding:5px 0;color:#1f2937;font-size:14px">${citizen.father_name}</td></tr>`
    : '';

  const statusColor = scanned ? '#dc2626' : '#16a34a';
  const statusBg = scanned ? '#fee2e2' : '#d1fae5';
  const statusText = scanned ? 'ALREADY SCANNED' : 'NOT YET SCANNED';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">
<div style="max-width:560px;margin:24px auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,0.10);">

  <!-- Header -->
  <div style="background:#4f46e5;padding:28px 28px 22px;text-align:center;">
    <p style="margin:0 0 6px;color:#c7d2fe;font-size:10px;letter-spacing:3px;text-transform:uppercase;font-weight:700">Event Ticket</p>
    <h1 style="margin:0 0 8px;color:#ffffff;font-size:20px;font-weight:700;line-height:1.3">${event.event_name}</h1>
    <p style="margin:0;color:#c7d2fe;font-size:13px">${fmt(event.event_date)}${event.location ? ' &nbsp;&bull;&nbsp; ' + event.location : ''}</p>
  </div>

  <!-- Greeting -->
  <div style="padding:24px 28px 0">
    <p style="margin:0 0 6px;color:#374151;font-size:15px">Dear <strong>${citizen.name}</strong>,</p>
    <p style="margin:0 0 20px;color:#6b7280;font-size:13px;line-height:1.6">Your ticket for <strong>${event.event_name}</strong> has been confirmed. Please present the QR code below at the entry gate.</p>
  </div>

  <!-- Person info table -->
  <div style="padding:0 28px 20px">
    <div style="background:#f9fafb;border-radius:8px;padding:16px">
      <table style="width:100%;border-collapse:collapse">
        <tr><td style="padding:5px 0;color:#6b7280;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;width:120px">Name</td><td style="padding:5px 0;color:#1f2937;font-size:14px;font-weight:600">${citizen.name}</td></tr>
        ${fatherRow}
        <tr><td style="padding:5px 0;color:#6b7280;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px">CNIC</td><td style="padding:5px 0;color:#1f2937;font-size:14px;font-family:monospace">${citizen.cnic}</td></tr>
        ${locationRow}
      </table>
    </div>
  </div>

  <!-- QR code -->
  <div style="padding:0 28px 20px;text-align:center">
    <div style="display:inline-block;padding:16px;border:2px dashed #e5e7eb;border-radius:12px">
      <img src="cid:qrcode" width="200" height="200" alt="QR Code" style="display:block;border-radius:4px" />
      <p style="margin:10px 0 2px;color:#374151;font-size:13px;font-weight:600">Scan at Entry Gate</p>
      <p style="margin:0 0 2px;color:#9ca3af;font-size:10px;font-family:monospace">Code: ${qrCode}</p>
      <p style="margin:0;color:#9ca3af;font-size:10px">Valid until: ${fmtDate(expiresAt)}</p>
    </div>
  </div>

  <!-- Status badge -->
  <div style="padding:0 28px 24px;text-align:center">
    <span style="display:inline-block;background:${statusBg};color:${statusColor};padding:7px 20px;border-radius:20px;font-size:12px;font-weight:700;letter-spacing:0.5px">&bull; ${statusText}</span>
  </div>

  <!-- Note -->
  <div style="padding:0 28px 20px">
    <p style="margin:0;color:#9ca3af;font-size:11px;text-align:center;line-height:1.6">This QR code is single-use only and will be invalidated after scanning.<br>Do not share this ticket with others.</p>
  </div>

  <!-- Footer -->
  <div style="background:#4f46e5;padding:14px 28px;text-align:center">
    <p style="margin:0;color:#c7d2fe;font-size:10px">CNIC VerificationPro &nbsp;&bull;&nbsp; Automated ticket delivery</p>
  </div>

</div>
</body>
</html>`;
}

// ─── Public API ───────────────────────────────────────────────────────────────

async function sendTicketEmail({ to, toName, citizen, event, qrCode, qrImageBase64, expiresAt, scanned = false, smtpConfig = null, overrideHtml = null }) {
  // Per-organizer SMTP config takes priority; fall back to global .env
  const smtpHost = (smtpConfig && smtpConfig.host) || process.env.SMTP_HOST || 'smtp.gmail.com';
  const smtpPort = (smtpConfig && smtpConfig.port) || parseInt(process.env.SMTP_PORT || '587', 10);
  const smtpUser = (smtpConfig && smtpConfig.user) || process.env.SMTP_USER;
  const smtpPass = (smtpConfig && smtpConfig.pass) || process.env.SMTP_PASS;
  const smtpFrom = smtpUser;
  const fromName = (smtpConfig && smtpConfig.fromName) || process.env.SMTP_FROM_NAME || 'CNIC VerificationPro';

  if (!smtpUser || !smtpPass) {
    throw new Error('Email not configured. Go to Settings → Email Configuration and save your SMTP credentials.');
  }

  const html = overrideHtml || buildTicketHtml({ citizen, event, qrCode, expiresAt, scanned });

  const rawMessage = buildMimeMessage({
    from: smtpFrom,
    fromName,
    to,
    toName: toName || citizen.name,
    subject: `Your Ticket: ${event.event_name}`,
    html,
    cidAttachments: [{
      cid: 'qrcode',
      filename: 'qrcode.png',
      contentType: 'image/png',
      content: Buffer.from(qrImageBase64, 'base64'),
    }],
  });

  const socket = await new Promise((resolve, reject) => {
    const s = net.createConnection(smtpPort, smtpHost);
    s.on('connect', () => resolve(s));
    s.on('error', reject);
  });

  await smtpConversation(socket, {
    user: smtpUser,
    pass: smtpPass,
    from: smtpFrom,
    to,
    rawMessage,
  });
}

module.exports = { sendTicketEmail };
