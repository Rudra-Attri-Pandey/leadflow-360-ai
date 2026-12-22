const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

// Declare TEST_DB_PATH so process.on('exit') cleanup actually deletes it.
const TEST_DB_PATH = path.join(os.tmpdir(), 'leadflow-360-ai-incident-prep-03r3-test.db');
process.env.DATABASE_PATH = TEST_DB_PATH;

// ============================================================
// LeadFlow 360 AI — Incident Prep Regression Tests
// Covers: fail-closed API_KEY in production, auth on lead routes,
// static guard blocks sensitive files, 444→404 status fix.
// ============================================================

test('LeadFlow: mutating routes require API_KEY when configured', async () => {
  process.env.NODE_ENV = 'production';
  process.env.API_KEY = 'test-api-key-12345';
  process.env.JWT_SECRET = 'local-test-only-not-a-production-secret';
  process.env.ADMIN_PASSWORD = 'local-test-only';
  for (const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','OMNIROUTE_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','NVIDIA_API_KEY']) delete process.env[key];

  // Clear cache to pick up API_KEY
  delete require.cache[require.resolve('../server')];
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;

    // Without API key header → 401
    const noKey = await fetch(base + '/api/leads');
    assert.equal(noKey.status, 401, `Expected 401 for GET /api/leads without API key, got ${noKey.status}`);

    // With invalid API key → 401
    const badKey = await fetch(base + '/api/leads', {
      headers: { 'x-api-key': 'wrong-key' },
    });
    assert.equal(badKey.status, 401, `Expected 401 for GET /api/leads with invalid API key, got ${badKey.status}`);

    // With valid API key → proceeds to business logic (may be 200, 400, or 500 but not 401)
    const validKey = await fetch(base + '/api/leads', {
      headers: { 'x-api-key': 'test-api-key-12345' },
    });
    assert.notEqual(validKey.status, 401, `Expected not-401 for GET /api/leads with valid API key, got ${validKey.status}`);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('LeadFlow: missing API_KEY in production → 503 fail-closed', async () => {
  process.env.NODE_ENV = 'production';
  delete process.env.API_KEY;
  process.env.JWT_SECRET = 'local-test-only-not-a-production-secret';
  process.env.ADMIN_PASSWORD = 'local-test-only';
  for (const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','OMNIROUTE_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','NVIDIA_API_KEY']) delete process.env[key];

  // Clear cache to pick up missing API_KEY
  delete require.cache[require.resolve('../server')];
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;

    // POST /api/leads/ingest without API_KEY in prod → 503
    const ingest = await fetch(base + '/api/leads/ingest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ raw_text: 'test' }),
    });
    assert.equal(ingest.status, 503, `Expected 503 for POST /api/leads/ingest without API_KEY in production, got ${ingest.status}`);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('LeadFlow: static guard blocks sensitive files', async () => {
  process.env.NODE_ENV = 'production';
  process.env.API_KEY = 'test-api-key-12345';
  process.env.JWT_SECRET = 'local-test-only-not-a-production-secret';
  process.env.ADMIN_PASSWORD = 'local-test-only';
  for (const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','OMNIROUTE_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','NVIDIA_API_KEY']) delete process.env[key];

  // Clear cache to pick up API_KEY
  delete require.cache[require.resolve('../server')];
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;

    // Blocked sensitive paths (including backend app.js, encoded, double-encoded, and case variants)
    const blockedPaths = [
      '/server.js', '/app.js', '/db.js', '/supabase.js', '/.env', '/.git/config',
      '/%73erver.js', '/%2573erver.js', '/%2eserver.js', '/%2edb.js', '/%2eenv',
      '/package.json', '/vercel.json', '/%76ercel.json',
      '/AGENTS.md', '/agents.md', '/%41GENTS.md',
      '/test/api.test.cjs', '/%74est/api.test.cjs', '/docs/JOURNAL.md', '/%64ocs/JOURNAL.md',
      '/nonexistent-probe.xyz',
    ];
    for (const p of blockedPaths) {
      const res = await fetch(base + p);
      assert.ok(res.status === 404 || res.status === 403, `Expected 404/403 for ${p}, got ${res.status}`);
    }
    const clientRes = await fetch(base + '/client.js');
    assert.equal(clientRes.status, 200, 'Expected /client.js allowlisted asset to return 200');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('LeadFlow: index.html is CSP-safe (external client.js + account.js, no inline scripts or handlers, no localStorage keys)', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('<script src="/client.js" defer></script>'), 'index.html must load /client.js');
  assert.ok(html.includes('<script src="/auth/account.js" defer></script>'), 'index.html must load /auth/account.js');
  const stripped = html
    .replace(/<script\s+src="\/client\.js"\s+defer><\/script>/i, '')
    .replace(/<script\s+src="\/auth\/account\.js"\s+defer><\/script>/i, '');
  assert.ok(!/<script(?:\s[^>]*)?>[\s\S]*?<\/script>/i.test(stripped), 'index.html must not contain inline scripts');
  assert.ok(!/\son(click|change|submit|input)=/i.test(html), 'index.html must not contain inline event handlers');
  const clientJs = fs.readFileSync(path.join(__dirname, '..', 'client.js'), 'utf8');
  assert.ok(!/\son(click|change|submit|input)=/i.test(clientJs), 'client.js must not inject inline event handlers');
  assert.ok(!/localStorage|lf_api_key|x-api-key/i.test(clientJs), 'client.js must not store API keys in localStorage');
});

test('LeadFlow: non-existent API route returns 404 not 444', async () => {
  process.env.NODE_ENV = 'production';
  process.env.API_KEY = 'test-api-key-12345';
  process.env.JWT_SECRET = 'local-test-only-not-a-production-secret';
  process.env.ADMIN_PASSWORD = 'local-test-only';
  for (const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','OMNIROUTE_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','NVIDIA_API_KEY']) delete process.env[key];

  // Clear cache to pick up API_KEY
  delete require.cache[require.resolve('../server')];
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;

    const res = await fetch(base + '/api/nonexistent-endpoint', {
      headers: { 'x-api-key': 'test-api-key-12345' },
    });
    assert.equal(res.status, 404, `Expected 404 for nonexistent API route, got ${res.status}`);
    assert.notEqual(res.status, 444, 'Should not return 444 (non-standard status)');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('LeadFlow: source contains requireApiKey on lead routes', async () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const getLeads = "app.get('/api/leads', requireApiKey";
  const postIngest = "app.post('/api/leads/ingest', requireApiKey";
  const postTranscript = "app.post('/api/leads/:id/transcript', requireApiKey";
  assert.ok(src.includes(getLeads), 'GET /api/leads should use requireApiKey');
  assert.ok(src.includes(postIngest), 'POST /api/leads/ingest should use requireApiKey');
  assert.ok(src.includes(postTranscript), 'POST /api/leads/:id/transcript should use requireApiKey');
  assert.ok(src.includes('decodeURIComponent(p)'), 'Static guard should iteratively decode URL-encoded paths');
  assert.ok(!src.includes('status(444)'), 'Should not use non-standard 444 status');
});

// Guaranteed temp DB cleanup after all tests complete
process.on('exit', () => {
  try { fs.rmSync(TEST_DB_PATH, { force: true }); } catch {}
});
