# CNIC QR Verification Backend (Node.js + Express + MongoDB)

A Node port of the original FastAPI/SQLite backend. Same routes, same JSON
shapes the frontend already expects, plus a couple of small additions.

## Quick start

```bash
cd backend
npm install
# Edit .env if you want to change the Mongo URI / admin password / CORS.
npm run dev      # auto-reload on changes (Node 18+ --watch)
# or
npm start
```

The server listens on `http://localhost:8000` by default. The frontend
already points to this URL via `NEXT_PUBLIC_API_URL`.

On startup the server connects to MongoDB, ensures three default vendors
exist (`VENDOR001`, `VENDOR002`, `VENDOR003`), and starts the Tesseract.js
OCR worker lazily on the first `/upload-cnic` call.

## Environment variables

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `8000` | HTTP port. |
| `MONGODB_URI` | _(required)_ | Atlas or self-hosted Mongo connection string. |
| `ADMIN_PASSWORD` | `admin` | Used by `POST /api/admin/login`. |
| `ADMIN_PASSWORD_HASH` | _(unset)_ | Optional bcrypt hash; takes precedence over plain password. |
| `JWT_SECRET` | `change-me-in-production-please` | Signing key for admin tokens. |
| `CORS_ORIGIN` | `*` | Comma-separated origins, or `*` for any. |
| `MAX_UPLOAD_BYTES` | `10485760` | Per-file upload size cap (10 MB default). |

## Route table

Every route from the original Python backend is preserved 1:1, plus a few
new ones marked **NEW**.

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | System info + headline stats. |
| GET | `/health` | Liveness check + dependency flags. |
| POST | `/upload-cnic` | Multipart upload. OCRs CNIC → upserts citizen. |
| POST | `/generate-qr` | Time-limited QR for a registered CNIC. |
| POST | `/generate-offline-qr` | Same, marked `offline_generated`. |
| POST | `/verify-qr` | One-shot verification; marks code as used. |
| POST | `/decode-qr-image` | **NEW.** Multipart upload of a QR photo → decoded payload. |
| GET | `/api/qr-status/:qr_code` | Inspect a QR without consuming it. |
| GET | `/api/citizen-status/:cnic` | Is this CNIC registered? Active QR count. |
| GET | `/api/qr-codes/:cnic` | Full QR history for a CNIC. |
| PUT | `/api/citizens/:cnic` | **NEW.** Update profile fields (phone/email/address/etc). |
| GET | `/api/vendors` | List active vendors. |
| POST | `/api/register-vendor` | Create vendor. Accepts JSON or form-data. |
| PUT | `/api/vendors/:vendor_id` | **NEW.** Update vendor fields. |
| DELETE | `/api/vendors/:vendor_id` | **NEW.** Soft delete (set `is_active=false`). Pass `?hard=true` to remove. |
| GET | `/api/verification-logs` | Latest logs; `?limit=N&vendor_id=...`. |
| GET | `/api/dashboard-stats` | Aggregate stats for the admin dashboard. |
| POST | `/sync-offline-data` | Resolve pending offline-generated QRs. |
| DELETE | `/api/cleanup-expired-qr` | Mark expired codes inactive. |
| POST | `/api/admin/login` | **NEW.** Exchange `{password}` for a 12 h JWT. |

The frontend doesn't have to change anything to keep working — every
response shape matches the previous Python version. The new endpoints
are additive.

## MongoDB schema

Four collections, all created on first write:

- **citizens** — `cnic` (unique 13-digit string), `name`, `father_name`, `birth_date`, optional `phone`/`email`/`address`, `created_at`, `updated_at`.
- **qrcodes** — `qr_code` (unique short token), `cnic`, `event_id`, `purpose`, `expires_at`, `used_at`, `used_by_vendor`, `is_active`, `sync_status`, `offline_generated`.
- **vendors** — `vendor_id` (unique), `vendor_name`, `location`, `event_id`, `is_active`, plus optional `contact_person`/`phone`/`description`.
- **verificationlogs** — `qr_code`, `vendor_id`, `cnic`, `verification_result` (enum), `ip_address`, `verified_at`.

Indexes are declared in the Mongoose schemas (`cnic`, `qr_code`,
`vendor_id`, `expires_at`, `is_active`, `verified_at`).

## OCR notes — and what happened to YOLO

The original backend used YOLO + EasyOCR (Python). We swapped to
**[tesseract.js](https://github.com/naptha/tesseract.js)** because:

1. Pure Node — no Python sidecar, no PyTorch, no GPU dependencies.
2. Identical parsing logic. The regex/heuristic that turns OCR lines into
   `name / father_name / cnic / birth_date` is a direct port from the
   Python version (`services/cnicParser.js`).
3. The YOLO model only localized the CNIC — the actual text extraction
   was always EasyOCR. Tesseract.js is "good enough" on framed phone
   photos. If you need higher accuracy on cluttered photos:

   - **Cloud OCR** (Google Vision, AWS Textract, Azure Form Recognizer)
     drop-in: replace `services/ocrService.js` with a function that
     returns `string[]` of detected lines.
   - **Python sidecar.** Keep your `cnic_detection_model.pt` and run a
     small FastAPI service exposing `POST /extract` returning text lines.
     The Node backend can call it via `fetch` and fall back to
     tesseract.js on failure. Wire-up is mechanical.

The YOLO model file (`cnic_detection_model.pt`) was removed from this
folder during the conversion. If you want it back, restore it from
version control — it's not used by the Node code path.

## Alternative QR scanning methods for students

The original "camera scanner" was a fake (it had a "Simulate Scan" button
that injected a hardcoded payload). Real student-facing QR ingestion
options, ranked by build effort:

### Implemented now

1. **Image upload + decode** — `POST /decode-qr-image` accepts a photo
   of the QR (e.g. screenshot from the student's phone). Backend uses
   [`jsqr`](https://github.com/cozmo/jsQR) + Jimp to extract the embedded
   payload, then the frontend forwards it to `/verify-qr`. Already wired
   into the verify page as the "Upload QR Image" button. **Best fallback
   when the camera path is flaky.**

### Easy to add next

2. **Real in-browser camera scanning** — replace the fake camera with
   [`html5-qrcode`](https://github.com/mebjas/html5-qrcode) or
   [`@zxing/browser`](https://github.com/zxing-js/browser). One package,
   one component, ~30 lines of code in `app/verify-qr/page.tsx`. Best UX.
3. **Manual code entry** — already present. Useful when QR is damaged
   and the student can read out the 8-character code. Pairs well with
   `GET /api/qr-status/:qr_code` for a soft pre-check.

### Hardware

4. **USB / Bluetooth barcode scanner** — most "QR readers" appear to the
   OS as a keyboard. They type the QR contents into whatever input is
   focused, then hit Enter. The current "manual input" textarea already
   works with these — point a vendor at it, plug in the scanner, scan,
   done. No code changes required.
5. **Dedicated handheld terminals** (e.g. Honeywell, Zebra) — same as
   above but ruggedized. Worth it for sustained event throughput.

### Out-of-band

6. **One-time PIN as a backup** — when generating a QR, also surface a
   short numeric code (e.g. last 6 of `qr_code`). The vendor types it if
   the QR can't be scanned. Server-side it's the same `qr_code` lookup.
7. **Wallet pass** — wrap the QR in an Apple Wallet `.pkpass` or Google
   Wallet generic pass. Students keep it on their lock screen, brightness
   auto-boosts, scan reliability goes up. Backend already produces the
   payload; you'd add a `/wallet/:qr_code.pkpass` endpoint.
8. **NFC tag in the student card** — write the QR payload to an
   NFC-capable card. Vendor taps phone instead of scanning. Useful where
   cameras are slow (low light, large queues). Same `/verify-qr` call.
9. **Magic link / push approval** — student scans with phone, gets a
   notification on their already-logged-in app, taps Approve. No QR
   needed at all on the vendor side. Heaviest path.

### Identity-bound (most secure)

10. **Face match against the CNIC photo** — at scan time, capture the
    student's face, compare to the photo extracted from their CNIC at
    registration. Defeats QR sharing. Requires a face-embedding model;
    `face-api.js` is the simplest start.
11. **CNIC photo re-scan at gate** — instead of QR, re-OCR the CNIC at
    the gate and look up by 13-digit number. Slow but no QR generation
    needed; the existing `/upload-cnic` already does this.

For an event-style deployment (the dominant use-case for this app), I'd
ship in this order: image upload (✅ done) → real camera scan → wallet
pass → PIN fallback. That covers ~99% of students with no extra
hardware.
