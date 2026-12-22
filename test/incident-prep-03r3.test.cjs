const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

// Isolate test databases to the OS temp dir — never write to repo root
process.env.DATABASE_PATH = path.join(os.tmpdir(), 'leadflow-360-ai-incident-prep-03r3-test.db');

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

    // Blocked sensitive paths (Express decodes req.path, so test non-encoded forms)
    const blockedPaths = ['/server.js', '/db.js', '/supabase.js', '/.env', '/.git/config'];
    // URL-encoded variants that must also be blocked
    const encodedPaths = ['/%73erver.js', '/%2eserver.js', '/%2edb.js', '/%2eenv', '/package.json'];
    for (const p of [...blockedPaths, ...encodedPaths]) {
      const res = await fetch(base + p);
      assert.ok(res.status === 404 || res.status === 403, `Expected 404/403 for ${p}, got ${res.status}`);
    }
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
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
  assert.ok(src.includes('decodeURIComponent(req.path)'), 'Static guard should decode URL-encoded paths');
  assert.ok(!src.includes('status(444)'), 'Should not use non-standard 444 status');
});

// Guaranteed temp DB cleanup after all tests complete
process.on('exit', () => {
  try { fs.rmSync(TEST_DB_PATH, { force: true }); } catch {}
});
