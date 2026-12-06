const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { createApp } = require('../src/app');
const { openDatabase } = require('../src/database');

const credentials = { name: 'Sam Hiker', email: 'sam@example.test', password: 'test-only passphrase' };
const account = { id: 1, name: credentials.name, email: credentials.email };

async function setup(context, filename = ':memory:', sessionSecret = randomBytes(32).toString('hex')) {
  const db = openDatabase(filename);
  const server = createApp({ db, sessionSecret }).listen(0, '127.0.0.1');
  let closed = false;

  async function close() {
    if (closed) return;
    closed = true;
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    db.close();
  }
  context.after(close);
  await once(server, 'listening');

  function request(path, { body, cookie, method = body ? 'POST' : 'GET' } = {}) {
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const route = path.startsWith('/') ? path : `/api/auth/${path}`;
    return fetch(`http://127.0.0.1:${server.address().port}${route}`, {
      method, headers, body: JSON.stringify(body), redirect: 'manual'
    });
  }

  return { request, db, close };
}

function sessionCookie(response) {
  const header = response.headers.get('set-cookie');
  assert.ok(header);
  return header.split(';')[0];
}

test('registers a user, hashes the password, and sets an HTTP-only session cookie', async (context) => {
  const { request, db } = await setup(context);
  const response = await request('register', { body: credentials });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { user: account });
  assert.match(response.headers.get('set-cookie'), /; HttpOnly/i);
  assert.match(response.headers.get('set-cookie'), /; SameSite=Strict/i);
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(account.id);
  assert.match(user.password_hash, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  const me = await request('me', { cookie: sessionCookie(response) });
  assert.deepEqual(await me.json(), { user: account });
  const dashboard = await request('/dashboard', { cookie: sessionCookie(response) });
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.headers.get('cache-control'), 'no-store');
  assert.match(await dashboard.text(), /Upcoming trips/);
  const login = await request('/login', { cookie: sessionCookie(response) });
  assert.equal(login.headers.get('location'), '/dashboard');
});

test('rejects duplicate emails regardless of capitalization', async (context) => {
  const { request } = await setup(context);
  assert.equal((await request('register', { body: credentials })).status, 201);
  const response = await request('register', { body: { ...credentials, email: '  SAM@example.test ' } });
  assert.equal(response.status, 409);
  assert.equal(response.headers.get('set-cookie'), null);
});

test('logs in with valid credentials and rotates the session identifier', async (context) => {
  const { request } = await setup(context);
  const originalCookie = sessionCookie(await request('register', { body: credentials }));
  const response = await request('login', { body: credentials, cookie: originalCookie });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { user: account });
  const newCookie = sessionCookie(response);
  assert.notEqual(newCookie, originalCookie);
  assert.equal((await request('me', { cookie: originalCookie })).status, 401);
  assert.equal((await request('me', { cookie: newCookie })).status, 200);
});

test('rejects incorrect passwords without issuing a session', async (context) => {
  const { request } = await setup(context);
  await request('register', { body: credentials });
  const response = await request('login', { body: { ...credentials, password: 'incorrect' } });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Email or password is incorrect.' });
  assert.equal(response.headers.get('set-cookie'), null);
});

test('rejects unauthorized access', async (context) => {
  const { request } = await setup(context);
  const response = await request('me');
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Log in to continue.' });
});

test('an empty dashboard renders zero values and no unresolved template placeholders', async (context) => {
  const { request } = await setup(context);
  const cookie = sessionCookie(await request('register', { body: credentials }));

  const response = await request('/dashboard', { cookie });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /data-stat="trips">0<\/dd>/);
  assert.match(html, /data-stat="gear">0%<\/dd>/);
  assert.match(html, /data-stat="budgets">\$0\.00<\/dd>/);
  assert.match(html, /<h3>No upcoming trips<\/h3>/);
  assert.doesNotMatch(html, /\{\{|<!--\s*dashboard:/);
});

test('the dashboard renders only the signed-in user’s upcoming trips and summaries', async (context) => {
  const { request, db } = await setup(context);
  const cookie = sessionCookie(await request('register', { body: credentials }));
  const otherUser = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run('Another hiker', 'other@example.test', 'test fixture').lastInsertRowid;
  const addTrip = db.prepare(`
    INSERT INTO trips (user_id, name, destination, start_date, end_date, trip_type, budget)
    VALUES (?, ?, ?, ?, ?, 'Camping', ?)
  `);
  const tripId = addTrip.run(account.id, '<Ridge walk>', 'Pine Valley', '2099-05-10', '2099-05-12', 12500)
    .lastInsertRowid;
  addTrip.run(otherUser, 'Private trip', 'Another forest', '2099-05-10', '2099-05-12', 75000);
  addTrip.run(account.id, 'Past trip', 'Another valley', '2000-05-10', '2000-05-12', 40000);
  db.prepare('INSERT INTO gear_items (trip_id, name, packed) VALUES (?, ?, 1), (?, ?, 0)')
    .run(tripId, 'Tent', tripId, 'Stove');
  db.prepare("INSERT INTO expenses (trip_id, category, amount) VALUES (?, 'Food', 2400)")
    .run(tripId);

  const response = await request('/dashboard', { cookie });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /data-stat="trips">1<\/dd>/);
  assert.match(html, /data-stat="gear">50%<\/dd>/);
  assert.match(html, /&lt;Ridge walk&gt;/);
  assert.match(html, /1 of 2 items packed/);
  assert.match(html, /\$125\.00/);
  assert.match(html, /\$24\.00 in planned expenses/);
  assert.doesNotMatch(html, /<Ridge walk>|Private trip|Past trip/);
  assert.doesNotMatch(html, /\{\{|<!--\s*dashboard:/);
});

test('preserves sessions across application restarts and rejects expired sessions', async (context) => {
  const directory = mkdtempSync(join(tmpdir(), 'rei-auth-test-'));
  try {
    const filename = join(directory, 'test.sqlite');
    const secret = randomBytes(32).toString('hex');
    const first = await setup(context, filename, secret);
    try {
      const cookie = sessionCookie(await first.request('register', { body: credentials }));
      await first.close();

      const restarted = await setup(context, filename, secret);
      try {
        const me = await restarted.request('me', { cookie });
        assert.equal(me.status, 200);
        assert.deepEqual(await me.json(), { user: account });

        restarted.db.prepare('UPDATE sessions SET expires_at = ?').run(Date.now() - 1000);
        assert.equal((await restarted.request('me', { cookie })).status, 401);
      } finally {
        await restarted.close();
      }
    } finally {
      await first.close();
    }
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test('logs out, clears the cookie, and invalidates it server-side', async (context) => {
  const { request } = await setup(context);
  const cookie = sessionCookie(await request('register', { body: credentials }));
  const response = await request('logout', { method: 'POST', cookie });
  assert.equal(response.status, 204);
  assert.match(response.headers.get('set-cookie'), /^rei\.sid=;/);
  assert.equal((await request('me', { cookie })).status, 401);
  const dashboard = await request('/dashboard', { cookie });
  assert.equal(dashboard.status, 302);
  assert.equal(dashboard.headers.get('location'), '/login');
});

test('rejects invalid registration input with a JSON error', async (context) => {
  const { request } = await setup(context);
  const response = await request('register', { body: { ...credentials, password: 'short' } });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'Use a password between 15 and 128 characters.' });
});
