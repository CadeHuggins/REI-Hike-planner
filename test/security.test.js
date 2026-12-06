const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const http = require('node:http');
const path = require('node:path');
const { test } = require('node:test');
const { createApp } = require('../src/app');
const { loadConfig } = require('../src/config');
const { openDatabase } = require('../src/database');

const credentials = { name: 'Test Hiker', email: 'hiker@example.test', password: 'test-only passphrase' };
const sessionSecret = () => randomBytes(32).toString('hex');

async function setup(context, options) {
  const db = openDatabase(':memory:');
  const server = createApp({ db, sessionSecret: sessionSecret(), ...options }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(async () => {
    try {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    } finally {
      db.close();
    }
  });
  const origin = `http://127.0.0.1:${server.address().port}`;

  function request(route, { method = 'GET', headers, body } = {}) {
    // Use Node HTTP so tests can send an explicit Host to the local upstream.
    return new Promise((resolve, reject) => {
      const client = http.request(origin + route, {
        method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }
      }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () => resolve(new Response(response.statusCode === 204 ? null : Buffer.concat(chunks), {
          status: response.statusCode, headers: response.headers
        })));
      });
      client.on('error', reject);
      client.end(JSON.stringify(body));
    });
  }
  return { db, request, origin };
}

test('production requires HTTPS and sets a hardened session cookie behind the trusted proxy', async (context) => {
  const { request } = await setup(context, { production: true });
  assert.equal((await request('/health')).status, 200);
  assert.equal((await request('/')).status, 400);
  const insecure = await request('/api/auth/register', { method: 'POST', body: credentials });
  assert.equal(insecure.status, 400);
  assert.equal(insecure.headers.get('set-cookie'), null);

  const proxied = { 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '198.51.100.10' };
  const registered = await request('/api/auth/register', { method: 'POST', headers: proxied, body: credentials });
  assert.equal(registered.status, 201);
  const cookie = registered.headers.get('set-cookie');
  assert.match(cookie, /^__Host-rei\.sid=/);
  assert.match(cookie, /; Path=\//i);
  assert.match(cookie, /; HttpOnly/i);
  assert.match(cookie, /; Secure/i);
  assert.match(cookie, /; SameSite=Strict/i);
  assert.doesNotMatch(cookie, /; Domain=/i);

  const headers = { ...proxied, Cookie: cookie.split(';')[0] };
  assert.equal((await request('/api/auth/me', { headers })).status, 200);
  const loggedOut = await request('/api/auth/logout', { method: 'POST', headers });
  assert.equal(loggedOut.status, 204);
  assert.match(loggedOut.headers.get('set-cookie'), /^__Host-rei\.sid=;/);
  assert.equal((await request('/api/auth/me', { headers })).status, 401);
});

test('ignores spoofed HTTPS headers from an untrusted peer', async (context) => {
  const { request } = await setup(context, { production: true, trustProxy: '192.0.2.2' });
  const response = await request('/api/auth/register', {
    method: 'POST',
    headers: { 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '192.0.2.2' },
    body: credentials
  });
  assert.equal(response.status, 400);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('sets browser security headers and keeps localhost usable over HTTP', async (context) => {
  const local = await setup(context);
  const production = await setup(context, { production: true });
  const response = await production.request('/', { headers: { 'X-Forwarded-Proto': 'https' } });
  const policy = response.headers.get('content-security-policy');
  for (const directive of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "frame-ancestors 'none'", 'upgrade-insecure-requests']) {
    assert.ok(policy.includes(directive), directive);
  }
  assert.match(response.headers.get('strict-transport-security'), /max-age=31536000/);
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('x-powered-by'), null);
  const http = await local.request('/');
  assert.equal(http.status, 200);
  assert.equal(http.headers.get('strict-transport-security'), null);
  assert.doesNotMatch(http.headers.get('content-security-policy'), /upgrade-insecure-requests/);
});

test('rejects cross-origin writes while allowing the application origin', async (context) => {
  const { request, origin } = await setup(context);
  for (const headers of [{ Origin: 'https://other.example' }, { 'Sec-Fetch-Site': 'same-site' }]) {
    assert.equal((await request('/api/auth/register', { method: 'POST', headers, body: credentials })).status, 403);
  }
  assert.equal((await request('/api/auth/register', {
    method: 'POST', headers: { Origin: origin, 'Sec-Fetch-Site': 'same-origin' }, body: credentials
  })).status, 201);
});

test('limits login and registration separately using the trusted client address', async (context) => {
  const { request } = await setup(context, { production: true });
  const attempt = (endpoint, ip) => request('/api/auth/' + endpoint, {
    method: 'POST',
    headers: { 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': ip },
    body: {}
  });
  const address = '198.51.100.10';
  for (const [endpoint, limit] of [['login', 10], ['register', 5]]) {
    for (let i = 0; i < limit; i++) assert.equal((await attempt(endpoint, address)).status, 400);
    const throttled = await attempt(endpoint, address);
    assert.equal(throttled.status, 429);
    assert.ok(Number(throttled.headers.get('retry-after')) > 0);
    assert.match((await throttled.json()).error, /Too many attempts/);
    assert.equal((await attempt(endpoint, '198.51.100.20')).status, 400);
  }
});

test('production failures return generic errors without SQL or stack details', async (context) => {
  const { request, db } = await setup(context, { production: true });
  const proxy = { 'X-Forwarded-Proto': 'https' };
  const signedIn = await request('/api/auth/register', { method: 'POST', headers: proxy, body: credentials });
  assert.equal(signedIn.status, 201);
  const headers = { ...proxy, Cookie: signedIn.headers.get('set-cookie').split(';')[0] };
  db.exec('DROP TABLE sessions');
  const api = await request('/api/auth/me', { headers });
  assert.equal(api.status, 500);
  assert.deepEqual(await api.json(), { error: 'Something went wrong. Please try again.' });
  const page = await request('/dashboard', { headers });
  assert.equal(page.status, 500);
  assert.equal(await page.text(), 'Something went wrong. Please try again.');
});

test('production requires a runtime secret, private absolute database path, and explicit proxy trust', () => {
  const env = { NODE_ENV: 'production', SESSION_SECRET: sessionSecret() };
  const database = path.resolve('data', 'production-test.sqlite');
  assert.throws(() => loadConfig({ ...env, SESSION_SECRET: '' }), /SESSION_SECRET/);
  assert.throws(() => loadConfig(env), /DATABASE_PATH/);
  assert.throws(() => loadConfig({ ...env, DATABASE_PATH: path.resolve('public', 'test.sqlite') }), /public directory/);
  for (const TRUST_PROXY of ['true', '1', '0.0.0.0/0', '::/0', '192.0.2.2/33', '']) {
    assert.throws(() => loadConfig({ ...env, DATABASE_PATH: database, TRUST_PROXY }), /TRUST_PROXY/);
  }
  const production = loadConfig({ ...env, DATABASE_PATH: database, HOST: '127.0.0.2', PORT: '8080' });
  assert.deepEqual(production.trustProxy, ['loopback']);
  assert.equal(production.host, '127.0.0.2');
  assert.equal(production.port, 8080);
  assert.equal(production.databasePath, database);
  const local = loadConfig({ SESSION_SECRET: sessionSecret() });
  assert.equal(local.production, false);
  assert.equal(local.trustProxy, false);
  assert.equal(local.host, '127.0.0.1');
  assert.equal(local.port, 3000);
});

test('Render proxy mode requires explicit opt-in on a production Render web service', () => {
  const env = {
    NODE_ENV: 'production', SESSION_SECRET: sessionSecret(), DATABASE_PATH: path.resolve('data', 'render-test.sqlite'),
    TRUST_PROXY: 'render', RENDER: 'true', RENDER_SERVICE_TYPE: 'web',
    RENDER_EXTERNAL_HOSTNAME: 'classroom-demo.onrender.com'
  };
  assert.equal(loadConfig(env).renderHostname, env.RENDER_EXTERNAL_HOSTNAME);
  for (const override of [
    { NODE_ENV: 'development' }, { RENDER: undefined }, { RENDER_SERVICE_TYPE: 'pserv' },
    { RENDER_EXTERNAL_HOSTNAME: 'example.com' }, { RENDER_EXTERNAL_HOSTNAME: 'demo.onrender.com:443' }
  ]) {
    assert.throws(() => loadConfig({ ...env, ...override }), /requires a production Render web service/);
  }
  assert.equal(loadConfig({ ...env, TRUST_PROXY: 'loopback' }).renderHostname, undefined);
});

test('Render mode rejects incomplete or ambiguous ingress and spoofed write origins', async (context) => {
  const hostname = 'classroom-demo.onrender.com';
  const { request } = await setup(context, { production: true, renderHostname: hostname });
  const ingress = { Host: hostname, 'X-Forwarded-Proto': 'https', 'CF-Connecting-IP': '198.51.100.10' };
  assert.equal((await request('/health')).status, 200);
  for (const spoofed of [
    { Host: 'other.example', 'X-Forwarded-Host': hostname },
    { 'X-Forwarded-Proto': 'http' }, { 'X-Forwarded-Proto': 'https, http' },
    { 'CF-Connecting-IP': '' }, { 'CF-Connecting-IP': '198.51.100.10, 192.0.2.7' },
    { 'CF-Connecting-IP': 'fe80::1%eth0' }
  ]) {
    const response = await request('/api/auth/register', {
      method: 'POST', headers: { ...ingress, ...spoofed }, body: credentials
    });
    assert.equal(response.status, 400, JSON.stringify(spoofed));
    assert.equal(response.headers.get('set-cookie'), null);
  }
  const crossOrigin = await request('/api/auth/register', {
    method: 'POST', headers: { ...ingress, Origin: 'https://other.example', 'X-Forwarded-Host': 'other.example' }, body: credentials
  });
  assert.equal(crossOrigin.status, 403);
  const signedIn = await request('/api/auth/register', {
    method: 'POST', headers: { ...ingress, Origin: `https://${hostname}` }, body: credentials
  });
  assert.equal(signedIn.status, 201);
  const cookie = signedIn.headers.get('set-cookie');
  assert.match(cookie, /^__Host-rei\.sid=/);
  for (const flag of ['Secure', 'HttpOnly', 'SameSite=Strict']) assert.ok(cookie.includes(flag));
  assert.equal((await request('/api/auth/me', { headers: { ...ingress, Cookie: cookie.split(';')[0] } })).status, 200);
});

test('spoofed forwarded address chains cannot bypass Render login limits', async (context) => {
  const hostname = 'classroom-demo.onrender.com';
  const { request } = await setup(context, { production: true, renderHostname: hostname });
  function attempt(client, claimed) {
    return request('/api/auth/login', {
      method: 'POST',
      headers: {
        Host: hostname, 'X-Forwarded-Proto': 'https', 'CF-Connecting-IP': client,
        'X-Forwarded-For': claimed, Forwarded: `for=${claimed}`
      },
      body: {}
    });
  }
  for (let i = 1; i <= 10; i++) {
    assert.equal((await attempt('198.51.100.10', `192.0.2.${i}`)).status, 400);
  }
  assert.equal((await attempt('198.51.100.10', '192.0.2.99')).status, 429);
  assert.equal((await attempt('198.51.100.20', '192.0.2.99')).status, 400);
});
