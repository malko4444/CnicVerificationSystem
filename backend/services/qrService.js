const QR = require('qrcode');
const jsQR = require('jsqr');
const Jimp = require('jimp');
const { v4: uuidv4 } = require('uuid');

function generateUniqueCode() {
  // 8-char uppercase token, same shape the Python version produced.
  return uuidv4().replace(/-/g, '').slice(0, 8).toUpperCase();
}

function createQrPayload({ qrCode, cnic, expiresAt, eventId = null }) {
  return JSON.stringify({
    code: qrCode,
    cnic,
    exp: expiresAt instanceof Date ? expiresAt.toISOString() : expiresAt,
    event: eventId,
    v: '1.0',
  });
}

async function generateQrImageBase64(payload) {
  const dataUrl = await QR.toDataURL(payload, {
    errorCorrectionLevel: 'L',
    margin: 4,
    width: 300,
    color: { dark: '#000000', light: '#FFFFFF' },
  });
  // Strip the data URL prefix so we return raw base64 (matches Python behavior).
  return dataUrl.replace(/^data:image\/png;base64,/, '');
}

// Decode a QR code from an image buffer using jsQR. Returns the decoded
// string, or null if no code was found.
async function decodeQrFromImage(buffer) {
  const image = await Jimp.read(buffer);
  // jsQR works on raw RGBA pixel data. Cap the size so huge phone shots
  // don't blow up memory.
  const MAX_DIM = 1024;
  if (image.bitmap.width > MAX_DIM || image.bitmap.height > MAX_DIM) {
    image.scaleToFit(MAX_DIM, MAX_DIM);
  }
  const { data, width, height } = image.bitmap;
  const result = jsQR(new Uint8ClampedArray(data), width, height);
  return result ? result.data : null;
}

module.exports = {
  generateUniqueCode,
  createQrPayload,
  generateQrImageBase64,
  decodeQrFromImage,
};
