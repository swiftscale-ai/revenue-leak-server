import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { writeFile, readFile } from 'fs/promises';
import { calculate, buildSmsText, CLINIC_CONFIG } from './calculator.js';
import { sendLeadSms } from './ghlService.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT        = process.env.PORT        || 3003;
const BOOKING_URL = process.env.BOOKING_URL || 'https://calendly.com/your-link';
const SENDER_NAME = process.env.SENDER_NAME || 'Mark Johnson, SwiftScale AI';
const GHL_API_KEY    = process.env.GHL_API_KEY;
const GHL_LOCATION_ID = process.env.GHL_LOCATION_ID;
const LEADS_FILE  = join(__dirname, 'leads.json');

const ghlReady = !!(GHL_API_KEY && GHL_LOCATION_ID);

const app = express();
app.use(cors());
app.use(express.json());

// ── Helpers ────────────────────────────────────────────────────────────────

function formatUkMobile(raw) {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('44')) return '+' + digits;
  if (digits.startsWith('0'))  return '+44' + digits.slice(1);
  return '+44' + digits;
}

async function saveLead(lead) {
  let leads = [];
  try {
    const raw = await readFile(LEADS_FILE, 'utf-8');
    leads = JSON.parse(raw);
  } catch { /* first lead */ }
  leads.unshift({ ...lead, createdAt: new Date().toISOString() });
  await writeFile(LEADS_FILE, JSON.stringify(leads, null, 2));
}

// ── Routes ─────────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => res.json({ ok: true, ghlReady }));

app.get('/api/clinic-types', (_req, res) => {
  res.json(Object.entries(CLINIC_CONFIG).map(([name, cfg]) => ({
    name, icon: cfg.icon, tagline: cfg.tagline,
  })));
});

// Calculate results (no side effects)
app.post('/api/calculate', (req, res) => {
  const { clinicType, answers } = req.body;
  if (!clinicType || !CLINIC_CONFIG[clinicType]) {
    return res.status(400).json({ error: 'Invalid clinic type' });
  }
  try {
    res.json(calculate(clinicType, answers));
  } catch (err) {
    console.error('[calculate]', err.message);
    res.status(500).json({ error: 'Calculation failed' });
  }
});

// Submit lead — save to file, create GHL contact, send SMS
app.post('/api/submit', async (req, res) => {
  const { name, mobile, clinicType, answers, results } = req.body;

  if (!name || !mobile) {
    return res.status(400).json({ error: 'Name and mobile are required' });
  }

  const mobileE164 = formatUkMobile(mobile);
  const smsBody    = buildSmsText(name, results, BOOKING_URL, SENDER_NAME);

  // Save lead locally (non-blocking)
  saveLead({ name, mobile: mobileE164, clinicType, answers, results })
    .catch((err) => console.warn('[leads] Save failed:', err.message));

  // Send SMS via GHL
  if (ghlReady) {
    try {
      const contactId = await sendLeadSms({
        name,
        phone:      mobileE164,
        message:    smsBody,
        apiKey:     GHL_API_KEY,
        locationId: GHL_LOCATION_ID,
      });
      console.log(`[ghl] SMS sent & contact created: ${contactId} (${name}, ${mobileE164})`);
    } catch (err) {
      console.error('[ghl] Failed:', err.message);
      // Don't fail the request — lead is saved locally even if GHL fails
    }
  } else {
    console.log('\n[sms] GHL not configured — would have sent:');
    console.log(`  To: ${mobileE164} (${name})`);
    console.log(`  Body:\n${smsBody}\n`);
  }

  res.json({ ok: true });
});

// View all captured leads
app.get('/api/leads', async (_req, res) => {
  try {
    const raw = await readFile(LEADS_FILE, 'utf-8');
    res.json(JSON.parse(raw));
  } catch {
    res.json([]);
  }
});

app.listen(PORT, () => {
  console.log(`Revenue Leak Calculator API → http://localhost:${PORT}`);
  console.log(`GHL SMS: ${ghlReady ? '✓ ready' : '✗ not configured'}`);
});
