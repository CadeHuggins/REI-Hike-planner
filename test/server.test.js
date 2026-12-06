const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const { createApp } = require('../src/app');
const { openDatabase } = require('../src/database');

test('the Express server responds to the root and health routes', async (context) => {
  const db = openDatabase(':memory:');
  const app = createApp({ db, sessionSecret: randomBytes(32).toString('hex') });
  const server = app.listen(0, '127.0.0.1');
  context.after(async () => {
    try {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    } finally {
      db.close();
    }
  });
  await once(server, 'listening');

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const home = await fetch(baseUrl);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /REI Hike Planner/);

  const login = await fetch(`${baseUrl}/login`);
  assert.equal(login.status, 200);
  assert.match(await login.text(), /Welcome back/);

  const dashboard = await fetch(`${baseUrl}/dashboard`, { redirect: 'manual' });
  assert.equal(dashboard.status, 302);
  assert.equal(dashboard.headers.get('location'), '/login');
  assert.equal((await fetch(`${baseUrl}/dashboard.html`)).status, 404);

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });
});
