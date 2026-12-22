const firebaseAuth = require('./firebase-auth');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const crypto = require('crypto');
const { initDB, saveDB, storeMode, storageTier, listLeads, getLeadById, insertLead, updateLeadStage, deleteLead, addActivity } = require('./db');
const { analyzeLeadText, processSalesTranscript } = require('./app');

const app = express();

// API responses may contain user-provided data; prevent HTTP cache retention.
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});


// Baseline browser response protections; preserve existing frontend behavior.
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const PORT = process.env.PORT || 3005;

const API_KEY = process.env.API_KEY;
if (!API_KEY) {
  console.warn('[WARN] API_KEY is not set — running in demo mode without API-key auth. Set API_KEY to protect mutating routes.');
}

function requireApiKey(req, res, next) {
  if (firebaseAuth.enabled) {
    return req.user ? next() : res.status(401).json({ success: false, error: 'Sign in with Google to continue.' });
  }
  if (!API_KEY) {
    if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'Authentication not configured (missing API_KEY)' });
    }
    return next(); // local dev demo mode only
  }
  const provided = req.headers['x-api-key'];
  if (!provided || !API_KEY || !timingSafeEqualStr(provided, API_KEY)) {
    return res.status(401).json({ success: false, error: 'Invalid or missing API key' });
  }
  next();
}

// Constant-time string comparison to prevent timing attacks on API_KEY.
function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

app.use(cors({ origin: (process.env.CORS_ORIGINS || 'http://localhost:3005').split(',') }));
app.use(express.json());

// Degraded-mode visibility: every response names the storage tier that served
// it (X-Storage-Tier: supabase | sqlite-wasm | memory), so "sometimes the data
// disappears" is debuggable in production without guessing.
app.use((req, res, next) => {
  res.setHeader('X-Storage-Tier', storageTier());
  next();
});

// Block internal server/auth modules and schema proposals BEFORE auth middleware
// so private files always return 404 (never 401/303).
app.use((req, res, next) => {
  let p = req.path;
  for (let i = 0; i < 3; i++) {
    let decoded;
    try { decoded = decodeURIComponent(p); } catch { return res.sendStatus(400); }
    if (decoded === p) break;
    p = decoded;
  }
  const lower = p.toLowerCase();
  if (/(^|\/)(server|app|db|supabase|firebase-auth|firebase-token)\.js$|(^|\/)account-schema\.sql$|(^|\/)firebase-auth-rollout\.md$|(^|\/)\.env(\.|$)|\.db$|\.sqlite3?$|(^|\/)package(-lock)?\.json$|(^|\/)\.git|(^|\/)\.(server|app|db|supabase)\.js$/i.test(lower)) {
    return res.status(404).json({ error: 'Not found' });
  }
  next();
});

// Optional Void Reformer Firebase Google Sign-In mode (APP_AUTH_MODE=firebase).
// When enabled, all workspace pages and /api/leads* routes require a verified
// __Host-vr-session HttpOnly cookie and exact APP_AUTH_ORIGIN on writes.
firebaseAuth.install(app, {
  requireAccount: (req) => !['/health', '/api/health', '/styles.css', '/client.js', '/logo.svg', '/logo.jpg', '/logo.png', '/favicon.ico'].includes(req.path.toLowerCase()),
  storageReady: require('./supabase').storageReady,
});
app.use('/auth', (_req, res) => res.status(404).json({ error: 'Not found' }));
app.use('/api/auth', (req, res, next) => (
  firebaseAuth.enabled && req.method === 'POST'
    ? res.status(410).json({ error: 'Use Google sign-in instead.' })
    : next()
));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    authMode: firebaseAuth.enabled ? 'firebase' : 'api-key',
    authConfigured: firebaseAuth.enabled ? firebaseAuth.configured : Boolean(API_KEY),
    storageTier: storageTier(),
  });
});

// SECURITY: Explicit public asset allowlist — backend app.js is NEVER served.
// Iteratively decode + lowercase paths before blocklist/allowlist matching so
// encoded, double-encoded, case-variant, doc, test, and unknown paths return 404.
const LEADFLOW_PUBLIC_ASSETS = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/client.js', ['client.js', 'application/javascript']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/logo.jpg', ['logo.jpg', 'image/jpeg']],
  ['/logo.svg', ['logo.svg', 'image/svg+xml']],
]);
const LEADFLOW_BLOCKED_PREFIXES = ['/agents.md', '/room.md', '/skill.md', '/claude.md', '/gemini.md', '/llms.txt', '/readme.md', '/test/', '/docs/'];
const LEADFLOW_BLOCKED_FILES = ['/package.json', '/package-lock.json', '/vercel.json', '/server.js', '/app.js', '/db.js', '/supabase.js', '/firebase-auth.js', '/firebase-token.js', '/account-schema.sql', '/firebase-auth-rollout.md', '/.env', '/.npmrc'];
const SENSITIVE = /(^|\/)(server|app|db|supabase|firebase-auth|firebase-token)\.js$|(^|\/)account-schema\.sql$|(^|\/)firebase-auth-rollout\.md$|(^|\/)\.env(\.|$)|\.db$|\.sqlite3?$|(^|\/)package(-lock)?\.json$|(^|\/)\.git|(^|\/)\.(server|app|db|supabase)\.js$/i;
app.use((req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/auth')) return next();
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(404).json({ error: 'Not found' });
  let p = req.path;
  for (let i = 0; i < 3; i++) {
    let decoded;
    try { decoded = decodeURIComponent(p); } catch { return res.sendStatus(400); }
    if (decoded === p) break;
    p = decoded;
  }
  const lower = p.toLowerCase();
  if (SENSITIVE.test(lower)
      || LEADFLOW_BLOCKED_PREFIXES.some(prefix => lower.startsWith(prefix))
      || LEADFLOW_BLOCKED_FILES.includes(lower)) {
    return res.status(404).json({ error: 'Not found' });
  }
  const asset = LEADFLOW_PUBLIC_ASSETS.get(lower);
  if (asset) {
    res.setHeader('Content-Type', asset[1]);
    return res.sendFile(path.join(__dirname, asset[0]));
  }
  return res.status(404).json({ error: 'Not found' });
});

app.get('/api/leads', requireApiKey, async (req, res) => {
  try {
    const leads = await listLeads();

    leads.forEach(obj => {
      if (obj.next_followup) {
        obj.is_overdue = new Date(obj.next_followup) < new Date() && obj.stage !== 'Contract Signed' && obj.stage !== 'Archived / Lost';
      }
      if (typeof obj.phone !== 'undefined') {
        obj.phone_digits = String(obj.phone || '').replace(/\D/g, '');
      }
    });

    const stats = {
      totalLeads: leads.length,
      hotLeads: leads.filter(l => l.score >= 80).length,
      totalPipelineValue: leads.reduce((sum, l) => sum + (l.budget_val || 0), 0),
      overdueAlerts: leads.filter(l => l.is_overdue).length
    };

    res.json({ success: true, stats, leads, store: storeMode() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/leads/ingest', requireApiKey, async (req, res) => {
  try {
    const { raw_text, name, contact, phone } = req.body;
    if (!raw_text) {
      return res.status(400).json({ success: false, error: "raw_text is required" });
    }
    if (typeof name === 'string' && name.length > 500) {
      return res.status(400).json({ success: false, error: "name exceeds maximum length of 500 characters" });
    }
    if (typeof contact === 'string' && contact.length > 500) {
      return res.status(400).json({ success: false, error: "contact exceeds maximum length of 500 characters" });
    }
    if (typeof phone === 'string' && phone.length > 30) {
      return res.status(400).json({ success: false, error: "phone exceeds maximum length of 30 characters" });
    }

    const analyzed = await analyzeLeadText(raw_text, name, contact, phone);
    const saved = await insertLead(analyzed);

    res.json({ success: true, message: "Lead ingested & qualified", lead: analyzed, id: saved ? saved.id : undefined, store: storeMode() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

function validateRouteId(id) {
  const s = String(id || '');
  if (/^\d+$/.test(s) && Number(s) > 0) return s;               // legacy integer id (dev mode)
  if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(s)) return s; // uuid (Supabase)
  return null;
}

app.put('/api/leads/:id/stage', requireApiKey, async (req, res) => {
  try {
    const { id } = req.params;
    if (!validateRouteId(id)) {
      return res.status(400).json({ success: false, error: "Invalid lead ID" });
    }
    if (firebaseAuth.enabled && !(await getLeadById(id))) {
      return res.status(404).json({ success: false, error: 'Lead not found' });
    }
    const { stage } = req.body;
    const validStages = [
      "Lead Ingestion",
      "SQL (Sales Qualified)",
      "Proposal & Negotiation",
      "Contract Signed",
      "Archived / Lost"
    ];
    
    if (!validStages.includes(stage)) {
      return res.status(400).json({ success: false, error: "Invalid pipeline stage" });
    }

    await updateLeadStage(id, stage);
    await addActivity(id, "Stage Updated", `Pipeline stage changed to ${stage}`);

    res.json({ success: true, message: `Pipeline stage updated to ${stage}` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/leads/:id/transcript', requireApiKey, async (req, res) => {
  try {
    const { id } = req.params;
    if (!validateRouteId(id)) {
      return res.status(400).json({ success: false, error: "Invalid lead ID" });
    }
    if (firebaseAuth.enabled && !(await getLeadById(id))) {
      return res.status(404).json({ success: false, error: 'Lead not found' });
    }
    const { transcript } = req.body;
    if (!transcript) {
      return res.status(400).json({ success: false, error: "transcript text is required" });
    }

    const result = await processSalesTranscript(id, transcript);
    res.json({ success: true, result });
  } catch (err) {
    if (err && err.statusCode === 400) {
      return res.status(400).json({ success: false, error: err.message });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/leads/:id', requireApiKey, async (req, res) => {
  try {
    const { id } = req.params;
    if (!validateRouteId(id)) {
      return res.status(400).json({ success: false, error: "Invalid lead ID" });
    }
    if (firebaseAuth.enabled && !(await getLeadById(id))) {
      return res.status(404).json({ success: false, error: 'Lead not found' });
    }
    await deleteLead(id);
    res.json({ success: true, message: "Lead record deleted" });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Return 404 for unknown API or non-allowlisted routes (never fall through to index.html)
app.use((req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  return res.status(404).json({ error: 'Not found' });
});

if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 LeadFlow 360 AI Server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
