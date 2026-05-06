// OCR service using system Tesseract binary (v4) with Jimp image preprocessing.
// Much more reliable than the tesseract.js JS wrapper for ID-card style images.

const { execFile } = require('child_process');
const { promisify } = require('util');
const path = require('path');
const os = require('os');
const fs = require('fs/promises');
const Jimp = require('jimp');

const execFileAsync = promisify(execFile);

// Converts to greyscale, boosts contrast, upscales for better Tesseract accuracy
async function preprocessImage(inputPath) {
  const tmpPath = path.join(os.tmpdir(), 'cnic_pre_' + Date.now() + '.png');
  try {
    const img = await Jimp.read(inputPath);

    // Upscale small images so Tesseract has enough pixels
    const MIN_WIDTH = 1400;
    if (img.bitmap.width < MIN_WIDTH) {
      const scale = MIN_WIDTH / img.bitmap.width;
      img.scale(scale, Jimp.RESIZE_BICUBIC);
    }

    img
      .greyscale()
      .normalize()
      .contrast(0.3)
      .sharpen();

    await img.writeAsync(tmpPath);
    return tmpPath;
  } catch (err) {
    console.warn('[OCR] preprocessing failed, using original:', err.message);
    return inputPath;
  }
}

async function runTesseract(imagePath, psm) {
  const outBase = path.join(os.tmpdir(), 'tess_out_' + Date.now());
  try {
    await execFileAsync('tesseract', [
      imagePath,
      outBase,
      '-l', 'eng',
      '--psm', String(psm),
      '--oem', '1',
      '-c', 'preserve_interword_spaces=1',
    ]);
    const text = await fs.readFile(outBase + '.txt', 'utf8');
    return text;
  } catch (err) {
    throw new Error('Tesseract failed: ' + err.message);
  } finally {
    fs.unlink(outBase + '.txt').catch(() => {});
  }
}

async function extractTextLines(imagePath) {
  let preprocessed = null;
  try {
    preprocessed = await preprocessImage(imagePath);

    // PSM 6 = uniform block of text (best for ID cards)
    let rawText = await runTesseract(preprocessed, 6);
    let lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

    // If we got very little, retry with PSM 3 (auto) and PSM 11 (sparse)
    if (lines.length < 4) {
      const raw3 = await runTesseract(preprocessed, 3);
      const lines3 = raw3.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines3.length > lines.length) lines = lines3;
    }

    if (lines.length < 4) {
      const raw11 = await runTesseract(preprocessed, 11);
      const lines11 = raw11.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines11.length > lines.length) lines = lines11;
    }

    return lines;
  } finally {
    if (preprocessed && preprocessed !== imagePath) {
      fs.unlink(preprocessed).catch(() => {});
    }
  }
}

async function shutdownOcr() {}

module.exports = { extractTextLines, shutdownOcr };
