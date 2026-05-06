const path = require('path');
const fs = require('fs');
const multer = require('multer');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const safeBase = (file.originalname || 'upload')
      .replace(/[^A-Za-z0-9._-]/g, '_')
      .slice(-80);
    cb(null, `${Date.now()}_${safeBase}`);
  },
});

function imageFilter(_req, file, cb) {
  const ok = /^image\/(png|jpe?g|webp|bmp)$/i.test(file.mimetype);
  if (!ok) return cb(new Error('Only image files are allowed (png, jpg, webp, bmp).'));
  cb(null, true);
}

const limits = {
  fileSize: Number(process.env.MAX_UPLOAD_BYTES || 10 * 1024 * 1024),
};

const upload = multer({ storage, fileFilter: imageFilter, limits });

module.exports = { upload, UPLOAD_DIR };
