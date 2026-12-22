const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const TEST_DB_PATH = path.join(os.tmpdir(), 'leadflow-360-ai-api-test.db');
process.env.DATABASE_PATH = TEST_DB_PATH;

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'local-test-only-not-a-production-secret';
process.env.ADMIN_PASSWORD = 'local-test-only';
process.env.API_KEY = 'local-test-api-key-12345';
for (const key of ['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','OMNIROUTE_API_KEY','GEMINI_API_KEY','ANTHROPIC_API_KEY','NVIDIA_API_KEY']) delete process.env[key];
test('HTTP validation and application startup', async () => {
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;

    const response = await fetch(base + '/api/leads/ingest', {method:'POST',headers:{'content-type':'application/json','x-api-key':'local-test-api-key-12345'},body:'{}'});
    assert.equal(response.status,400);
    assert.ok((await response.json()).error);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-powered-by'), null);

  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

// Cleanup temp DB
process.on('exit', () => {
  try { fs.rmSync(TEST_DB_PATH, { force: true }); } catch {}
});