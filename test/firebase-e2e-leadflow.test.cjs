'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');

const ORIGIN = 'https://leadflow-preview.example.com';
const PROJECT_ID = 'void-reformer-auth';
const SB_URL = 'https://example.supabase.co';
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const PUB_PEM = publicKey.export({ type: 'spki', format: 'pem' });
const encode = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');

function mintToken(sub, extra = {}) {
  const now = Math.floor(Date.now() / 1000);
  const h = encode({ alg: 'RS256', kid: 'lf-test-key' });
  const p = encode({
    iss: 'https://securetoken.google.com/' + PROJECT_ID,
    aud: PROJECT_ID,
    sub,
    iat: now,
    auth_time: now,
    exp: now + 3600,
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
    ...extra,
  });
  const sig = crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), privateKey).toString('base64url');
  return `${h}.${p}.${sig}`;
}

test('LeadFlow Firebase E2E: two-account owner isolation, logout, origin checks, and no shared browser credentials', async () => {
  const prevEnv = { ...process.env };
  const origFetch = globalThis.fetch;

  process.env.NODE_ENV = 'production';
  process.env.APP_AUTH_MODE = 'firebase';
  process.env.APP_AUTH_ORIGIN = ORIGIN;
  process.env.FIREBASE_WEB_API_KEY = 'synthetic-public-firebase-key';
  process.env.FIREBASE_WEB_APP_ID = '1:123456:web:abcdef123456';
  process.env.SUPABASE_URL = SB_URL;
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_synthetic_only';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'must-never-be-sent';
  delete process.env.API_KEY;

  // In-memory owner-isolated Supabase PostgREST mock enforcing owner_id filters
  const tables = {
    leadflow_leads_firebase_accounts: [],
    leadflow_activities_firebase_accounts: [],
  };
  let nextLeadId = 1;
  const seenAuthHeaders = [];
  const seenApiKeys = [];

  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.startsWith('http://127.0.0.1')) return origFetch(url, opts);
    if (u === 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com') {
      return new Response(JSON.stringify({ 'lf-test-key': PUB_PEM }), { headers: { 'cache-control': 'max-age=300' } });
    }
    if (u.startsWith(SB_URL + '/rest/v1/')) {
      const parsed = new URL(u);
      const table = decodeURIComponent(parsed.pathname.replace('/rest/v1/', ''));
      const headers = opts.headers || {};
      seenApiKeys.push(headers.apikey);
      seenAuthHeaders.push(headers.Authorization);
      assert.equal(headers.apikey, process.env.SUPABASE_PUBLISHABLE_KEY, 'Must use publishable key, never service_role');
      assert.notEqual(headers.Authorization, 'Bearer ' + process.env.SUPABASE_SERVICE_ROLE_KEY, 'Must never send service_role');
      if (!Object.hasOwn(tables, table)) return new Response(JSON.stringify({ error: 'unexpected table' }), { status: 404 });

      const rows = tables[table];
      const method = (opts.method || 'GET').toUpperCase();
      const ownerFilter = parsed.searchParams.get('owner_id');
      const idFilter = parsed.searchParams.get('id');
      const leadIdFilter = parsed.searchParams.get('lead_id');

      if (method === 'POST') {
        const body = JSON.parse(opts.body);
        assert.ok(body.owner_id, 'POST body must carry owner_id');
        const row = { ...body, id: nextLeadId++ };
        rows.push(row);
        return new Response(JSON.stringify([row]), { status: 201, headers: { 'content-type': 'application/json' } });
      }
      const match = (r) => {
        if (ownerFilter && r.owner_id !== ownerFilter.slice(3)) return false;
        if (idFilter && String(r.id) !== idFilter.slice(3)) return false;
        if (leadIdFilter && String(r.lead_id) !== leadIdFilter.slice(3)) return false;
        return true;
      };
      if (method === 'GET') {
        return new Response(JSON.stringify(rows.filter(match)), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (method === 'PATCH') {
        const patch = JSON.parse(opts.body);
        const updated = [];
        for (const r of rows) {
          if (match(r)) { Object.assign(r, patch); updated.push(r); }
        }
        return new Response(JSON.stringify(updated), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (method === 'DELETE') {
        const removed = rows.filter(match);
        tables[table] = rows.filter((r) => !match(r));
        return new Response(JSON.stringify(removed), { status: 200, headers: { 'content-type': 'application/json' } });
      }
    }
    throw new Error('Unexpected fetch URL in test: ' + u);
  };

  for (const mod of ['../firebase-token', '../firebase-auth', '../supabase', '../db', '../server']) {
    delete require.cache[require.resolve(mod)];
  }
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;

    // 1. Unauthenticated / redirects to /auth/login; API returns 401; internal auth files return 404
    const rootNoAuth = await fetch(base + '/', { redirect: 'manual' });
    assert.equal(rootNoAuth.status, 303);
    assert.equal(rootNoAuth.headers.get('location'), '/auth/login');
    assert.equal((await fetch(base + '/api/leads')).status, 401);
    for (const p of ['/firebase-auth.js', '/firebase-token.js', '/account-schema.sql', '/FIREBASE-AUTH-ROLLOUT.md', '/app.js']) {
      assert.equal((await fetch(base + p)).status, 404, `Expected 404 for ${p}`);
    }
    assert.equal((await fetch(base + '/auth/account.js')).status, 200);
    assert.equal((await fetch(base + '/client.js')).status, 200);

    // 2. Session creation enforces Origin & valid RS256 Google-verified token
    const aliceToken = mintToken('uid-alice');
    const bobToken = mintToken('uid-bob');
    assert.equal((await fetch(base + '/auth/firebase/session', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
      body: JSON.stringify({ token: aliceToken }),
    })).status, 403);

    const aliceSess = await fetch(base + '/auth/firebase/session', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ token: aliceToken }),
    });
    assert.equal(aliceSess.status, 200);
    const aliceSetCookie = aliceSess.headers.get('set-cookie');
    assert.match(aliceSetCookie, /__Host-vr-session=/);
    assert.match(aliceSetCookie, /HttpOnly/i);
    assert.match(aliceSetCookie, /Secure/i);
    assert.match(aliceSetCookie, /SameSite=Lax/i);
    const aliceCookie = aliceSetCookie.split(';')[0];

    const bobSess = await fetch(base + '/auth/firebase/session', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ token: bobToken }),
    });
    assert.equal(bobSess.status, 200);
    const bobCookie = bobSess.headers.get('set-cookie').split(';')[0];

    // 3. Alice ingests a lead; Bob cannot see, update, annotate, or delete it
    const aliceIngest = await fetch(base + '/api/leads/ingest', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: aliceCookie },
      body: JSON.stringify({ name: 'Alice Prospect', contact: 'alice@example.com', raw_text: 'Need enterprise CRM budget 200000 urgent' }),
    });
    assert.equal(aliceIngest.status, 200);
    const aliceLeadId = (await aliceIngest.json()).id;
    assert.ok(aliceLeadId);

    const aliceLeads = await (await fetch(base + '/api/leads', { headers: { cookie: aliceCookie } })).json();
    assert.equal(aliceLeads.leads.length, 1);
    assert.equal(aliceLeads.leads[0].owner_id, 'uid-alice');

    const bobLeads = await (await fetch(base + '/api/leads', { headers: { cookie: bobCookie } })).json();
    assert.equal(bobLeads.leads.length, 0);

    // Cross-account mutations return 404 and leave Alice's lead untouched
    assert.equal((await fetch(base + `/api/leads/${aliceLeadId}/stage`, {
      method: 'PUT', headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: bobCookie },
      body: JSON.stringify({ stage: 'Contract Signed' }),
    })).status, 404);
    assert.equal((await fetch(base + `/api/leads/${aliceLeadId}/transcript`, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: bobCookie },
      body: JSON.stringify({ transcript: 'hijack attempt' }),
    })).status, 404);
    assert.equal((await fetch(base + `/api/leads/${aliceLeadId}`, {
      method: 'DELETE', headers: { origin: ORIGIN, cookie: bobCookie },
    })).status, 404);
    assert.equal(tables.leadflow_leads_firebase_accounts.length, 1);

    // 4. Owner can update and delete their own lead
    assert.equal((await fetch(base + `/api/leads/${aliceLeadId}/stage`, {
      method: 'PUT', headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: aliceCookie },
      body: JSON.stringify({ stage: 'SQL (Sales Qualified)' }),
    })).status, 200);
    assert.equal((await fetch(base + `/api/leads/${aliceLeadId}`, {
      method: 'DELETE', headers: { origin: ORIGIN, cookie: aliceCookie },
    })).status, 200);
    assert.equal(tables.leadflow_leads_firebase_accounts.length, 0);

    // 5. Logout clears the HttpOnly cookie
    const logoutBadOrigin = await fetch(base + '/auth/logout', { method: 'POST', headers: { origin: 'https://evil.example', cookie: aliceCookie } });
    assert.equal(logoutBadOrigin.status, 403);
    const logout = await fetch(base + '/auth/logout', { method: 'POST', headers: { origin: ORIGIN, cookie: aliceCookie } });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('set-cookie'), /__Host-vr-session=;/);

    // 6. Browser code contains no shared credential / localStorage API key
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    const client = fs.readFileSync(path.join(__dirname, '..', 'client.js'), 'utf8');
    for (const s of ['lf_api_key', 'settingApiKey', 'localStorage', 'x-api-key']) {
      assert.ok(!html.includes(s), `index.html must not contain ${s}`);
      assert.ok(!client.includes(s), `client.js must not contain ${s}`);
    }
    assert.ok(seenAuthHeaders.every((h) => h === 'Bearer ' + aliceToken || h === 'Bearer ' + bobToken));
    assert.ok(seenApiKeys.every((k) => k === process.env.SUPABASE_PUBLISHABLE_KEY));
  } finally {
    globalThis.fetch = origFetch;
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    for (const k of Object.keys(process.env)) { if (!(k in prevEnv)) delete process.env[k]; }
    Object.assign(process.env, prevEnv);
    for (const mod of ['../firebase-token', '../firebase-auth', '../supabase', '../db', '../server']) {
      delete require.cache[require.resolve(mod)];
    }
  }
});
