// Robust CNIC parser for Pakistani National Identity Cards.
// Handles messy OCR output from both good and poor quality scans.

// ─── Regex patterns ────────────────────────────────────────────────────────────
const CNIC_RE = /\b(\d{5}[-\s]?\d{7}[-\s]?\d{1}|\d{13})\b/;
const DATE_PATTERNS = [
  /\b(\d{1,2}[.\/\-]\d{1,2}[.\/\-]\d{4})\b/,
  /\b(\d{4}[.\/\-]\d{1,2}[.\/\-]\d{1,2})\b/,
  /\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})\b/i,
  /\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}\s*,?\s*\d{4})\b/i,
];

const NAME_LABELS   = ['name', 'naam'];
const FATHER_LABELS = ["father's name", "father name", "husband's name", "husband name", 's/o', 'son of', 'w/o', 'd/o'];
const DOB_LABELS    = ['date of birth', 'dob', 'birth date', 'date of birth/'];
const SKIP_LABELS   = ['identity', 'national', 'republic', 'pakistan', 'islamic', 'card', 'expiry', 'issue', 'gender', 'country'];

function cleanText(s) {
  return s.replace(/[|\\[\]{}<>]/g, '').replace(/\s+/g, ' ').trim();
}

function isNameLine(line) {
  // Must be mostly alphabetic, not too short, not a label
  const clean = cleanText(line);
  if (clean.length < 3) return false;
  if (/\d/.test(clean)) return false;
  const lower = clean.toLowerCase();
  if (SKIP_LABELS.some(l => lower.includes(l))) return false;
  if (NAME_LABELS.some(l => lower === l)) return false;
  if (FATHER_LABELS.some(l => lower.includes(l))) return false;
  if (DOB_LABELS.some(l => lower.includes(l))) return false;
  // At least 2 words of mostly letters OR one capitalized word
  const alphaRatio = (clean.replace(/[^a-zA-Z]/g, '').length) / clean.length;
  return alphaRatio > 0.7;
}

function findDate(text) {
  for (const re of DATE_PATTERNS) {
    const m = text.match(re);
    if (m) return m[1] || m[0];
  }
  return null;
}

function normalizeCnic(raw) {
  return raw.replace(/[-\s]/g, '');
}

function parseCnicInformation(texts) {
  const result = { name: '', father_name: '', cnic: '', birth_date: '', all_text: texts };

  // ── 1. CNIC number ─────────────────────────────────────────────────────────
  for (const line of texts) {
    const m = line.match(CNIC_RE);
    if (m) {
      const normalized = normalizeCnic(m[0]);
      if (normalized.length === 13) {
        result.cnic = normalized;
        break;
      }
    }
  }

  // ── 2. Collect candidate name lines ────────────────────────────────────────
  const nameLines = [];
  for (let i = 0; i < texts.length; i++) {
    const lower = texts[i].toLowerCase().trim();

    // Direct label match → take next non-label line as value
    if (NAME_LABELS.some(l => lower === l || lower === l + ':')) {
      for (let j = i + 1; j < Math.min(i + 3, texts.length); j++) {
        if (isNameLine(texts[j])) {
          nameLines.push({ idx: j, text: cleanText(texts[j]), type: 'name' });
          break;
        }
      }
    }

    if (FATHER_LABELS.some(l => lower.includes(l))) {
      for (let j = i + 1; j < Math.min(i + 3, texts.length); j++) {
        if (isNameLine(texts[j])) {
          nameLines.push({ idx: j, text: cleanText(texts[j]), type: 'father' });
          break;
        }
      }
    }

    // "Name: John Doe" on the same line
    if (lower.startsWith('name') && texts[i].includes(':')) {
      const part = texts[i].split(':').slice(1).join(':').trim();
      if (isNameLine(part)) nameLines.push({ idx: i, text: cleanText(part), type: 'name' });
    }
  }

  // ── 3. Assign name / father_name from matches ──────────────────────────────
  for (const entry of nameLines) {
    if (entry.type === 'name' && !result.name) result.name = entry.text;
    if (entry.type === 'father' && !result.father_name) result.father_name = entry.text;
  }

  // ── 4. Fallback: grab consecutive clean name-looking lines ─────────────────
  // Pakistani CNICs typically have Name on one line, Father on next
  if (!result.name || !result.father_name) {
    const candidates = texts
      .map((t, i) => ({ i, t: cleanText(t) }))
      .filter(({ t }) => isNameLine(t));

    if (!result.name && candidates.length > 0)      result.name = candidates[0].t;
    if (!result.father_name && candidates.length > 1) result.father_name = candidates[1].t;
  }

  // ── 5. Birth date ──────────────────────────────────────────────────────────
  // Prefer line after DOB label
  for (let i = 0; i < texts.length && !result.birth_date; i++) {
    const lower = texts[i].toLowerCase();
    if (DOB_LABELS.some(l => lower.includes(l))) {
      // Check same line first
      const inLine = findDate(texts[i]);
      if (inLine) { result.birth_date = inLine; break; }
      // Then next line
      if (i + 1 < texts.length) {
        const next = findDate(texts[i + 1]);
        if (next) { result.birth_date = next; break; }
      }
    }
  }
  // Fallback: any date in any line
  if (!result.birth_date) {
    for (const line of texts) {
      const found = findDate(line);
      if (found) { result.birth_date = found; break; }
    }
  }

  return result;
}

module.exports = { parseCnicInformation };
