const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { test } = require('node:test');
const { createApp } = require('../src/app');
const { openDatabase } = require('../src/database');

const plan = {
  name: 'Ridge loop', destination: 'Pine Basin', startDate: '2099-05-01',
  endDate: '2099-05-02', tripType: 'Backpacking', description: 'Camp near the ridge.',
  budgetCents: 12599
};

async function setup(context) {
  const db = openDatabase(':memory:');
  const server = createApp({ db, sessionSecret: randomBytes(32).toString('hex') }).listen(0, '127.0.0.1');
  context.after(async () => {
    try {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    } finally {
      db.close();
    }
  });
  await once(server, 'listening');

  function request(path, { method = 'GET', body, cookie } = {}) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers, body: JSON.stringify(body), redirect: 'manual'
    });
  }

  async function register(name) {
    const response = await request('/api/auth/register', {
      method: 'POST',
      body: { name, email: `${name}@example.test`, password: 'test-only passphrase' }
    });
    assert.equal(response.status, 201);
    return response.headers.get('set-cookie').split(';')[0];
  }

  return { request, register, db };
}

test('creates, lists, views, edits, and deletes a saved trip', async (context) => {
  const { request, register, db } = await setup(context);
  const cookie = await register('hiker');
  const created = await request('/api/trips', { method: 'POST', cookie, body: plan });
  assert.equal(created.status, 201);
  const { trip } = await created.json();
  const endpoint = `/api/trips/${trip.id}`;
  assert.equal(created.headers.get('location'), endpoint);
  assert.deepEqual(trip, { id: trip.id, ...plan });

  const individual = await request(endpoint, { cookie });
  assert.equal(individual.status, 200);
  assert.deepEqual(await individual.json(), { trip });
  assert.deepEqual(await (await request('/api/trips', { cookie })).json(), { trips: [trip] });
  assert.match(await (await request('/dashboard', { cookie })).text(), new RegExp(`href="/trips/${trip.id}">Ridge loop`));

  const updatedFields = { ...plan, name: 'Lakeside camp', tripType: 'Camping', budgetCents: 22050 };
  const updated = await request(endpoint, { method: 'PUT', cookie, body: updatedFields });
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { trip: { id: trip.id, ...updatedFields } });
  assert.deepEqual(await (await request(endpoint, { cookie })).json(), { trip: { id: trip.id, ...updatedFields } });

  db.prepare('INSERT INTO gear_items (trip_id, name) VALUES (?, ?)').run(trip.id, 'Tent');
  db.prepare("INSERT INTO expenses (trip_id, category, amount) VALUES (?, 'Camping and permits', ?)")
    .run(trip.id, 1400);
  assert.equal((await request(endpoint, { method: 'DELETE', cookie })).status, 204);
  assert.equal((await request(endpoint, { cookie })).status, 404);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM gear_items WHERE trip_id = ?').get(trip.id).count, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM expenses WHERE trip_id = ?').get(trip.id).count, 0);
  assert.deepEqual(await (await request('/api/trips', { cookie })).json(), { trips: [] });
});

test('protects trip pages and scopes API access to the trip owner', async (context) => {
  const { request, register } = await setup(context);
  const [owner, other] = await Promise.all([register('owner'), register('guest')]);
  const created = await request('/api/trips', { method: 'POST', cookie: owner, body: plan });
  const { trip } = await created.json();
  const endpoint = `/api/trips/${trip.id}`;

  assert.equal((await request('/api/trips')).status, 401);
  for (const path of ['/trips', '/trips/new', `/trips/${trip.id}`, `/trips/${trip.id}/edit`]) {
    const protectedPage = await request(path);
    assert.equal(protectedPage.status, 302);
    assert.equal(protectedPage.headers.get('location'), '/login');
  }
  assert.deepEqual(await (await request('/api/trips', { cookie: other })).json(), { trips: [] });
  assert.equal((await request(endpoint, { cookie: other })).status, 404);
  assert.equal((await request(endpoint, { method: 'PUT', body: plan, cookie: other })).status, 404);
  assert.equal((await request(endpoint, { method: 'DELETE', cookie: other })).status, 404);
  assert.equal((await request(endpoint, { cookie: owner })).status, 200);
});

test('rejects invalid dates, trip fields, and budgets without saving a trip', async (context) => {
  const { request, register } = await setup(context);
  const cookie = await register('hiker');
  for (const invalid of [
    { name: '  ' }, { destination: 123 }, { tripType: '' }, { startDate: '2099-02-29' },
    { endDate: '2099-04-30' }, { budgetCents: -1 }, { budgetCents: 1.5 },
    { budgetCents: '100' }, { description: 'a'.repeat(1501) }
  ]) {
    const response = await request('/api/trips', { method: 'POST', body: { ...plan, ...invalid }, cookie });
    assert.equal(response.status, 400, JSON.stringify(invalid));
    assert.equal(typeof (await response.json()).error, 'string');
  }
  assert.deepEqual(await (await request('/api/trips', { cookie })).json(), { trips: [] });
});

test('adds, retrieves, renames, packs, unpacks, and deletes saved gear', async (context) => {
  const { request, register } = await setup(context);
  const cookie = await register('hiker');
  const tripResponse = await request('/api/trips', { method: 'POST', cookie, body: plan });
  const { trip } = await tripResponse.json();
  const endpoint = `/api/trips/${trip.id}/gear`;
  const getGear = async () => (await request(endpoint, { cookie })).json();
  const dashboard = async () => (await request('/dashboard', { cookie })).text();
  assert.deepEqual(await getGear(), { items: [] });
  assert.match(await dashboard(), /No gear items yet · 0% packed/);

  const created = await request(endpoint, { method: 'POST', cookie, body: { name: '  Tent  ' } });
  assert.equal(created.status, 201);
  const { item } = await created.json();
  const itemPath = `${endpoint}/${item.id}`;
  assert.equal(created.headers.get('location'), itemPath);
  assert.deepEqual(item, { id: item.id, name: 'Tent', packed: false });
  assert.equal((await request(endpoint, { method: 'POST', cookie, body: { name: 'Stove' } })).status, 201);

  async function change(body, expected) {
    const response = await request(itemPath, { method: 'PATCH', cookie, body });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { item: { id: item.id, ...expected } });
    assert.deepEqual((await getGear()).items[0], { id: item.id, ...expected });
  }
  await change({ name: 'Ground sheet' }, { name: 'Ground sheet', packed: false });
  await change({ packed: true }, { name: 'Ground sheet', packed: true });
  const packedDashboard = await dashboard();
  assert.match(packedDashboard, /data-stat="gear">50%/);
  assert.match(packedDashboard, /1 of 2 items packed · 50%/);
  await change({ packed: false }, { name: 'Ground sheet', packed: false });
  assert.match(await dashboard(), /0 of 2 items packed · 0%/);

  assert.equal((await request(itemPath, { method: 'DELETE', cookie })).status, 204);
  assert.equal((await request(itemPath, { method: 'DELETE', cookie })).status, 404);
  assert.deepEqual((await getGear()).items.map(({ name }) => name), ['Stove']);
});

test('rejects invalid gear inputs and cross-account or cross-trip item access', async (context) => {
  const { request, register } = await setup(context);
  const [owner, other] = await Promise.all([register('owner'), register('guest')]);
  async function createTrip(cookie) {
    const response = await request('/api/trips', { method: 'POST', cookie, body: plan });
    return (await response.json()).trip.id;
  }
  const tripId = await createTrip(owner);
  const otherTripId = await createTrip(other);
  const endpoint = `/api/trips/${tripId}/gear`;
  const created = await request(endpoint, { method: 'POST', cookie: owner, body: { name: 'Tent' } });
  const { item } = await created.json();
  const itemPath = `${endpoint}/${item.id}`;
  assert.equal((await request(endpoint)).status, 401);

  for (const [path, method, body] of [
    [endpoint, 'GET'],
    [endpoint, 'POST', { name: 'Stove' }],
    [itemPath, 'PATCH', { packed: true }],
    [itemPath, 'DELETE'],
    [`/api/trips/${otherTripId}/gear/${item.id}`, 'PATCH', { name: 'Rope' }],
    [`/api/trips/${otherTripId}/gear/${item.id}`, 'DELETE']
  ]) {
    assert.equal((await request(path, { method, body, cookie: other })).status, 404);
  }
  for (const body of [{ name: '   ' }, { name: 123 }, { name: 'a'.repeat(101) }, { name: 'a\nb' }]) {
    assert.equal((await request(endpoint, { method: 'POST', cookie: owner, body })).status, 400);
  }
  for (const body of [{}, { packed: 'false' }, { name: '' }, { packed: null }]) {
    assert.equal((await request(itemPath, { method: 'PATCH', cookie: owner, body })).status, 400);
  }
  assert.deepEqual(await (await request(endpoint, { cookie: owner })).json(), { items: [item] });
});

test('creates, retrieves, edits, and deletes expenses with exact cent totals', async (context) => {
  const { request, register, db } = await setup(context);
  const cookie = await register('account');
  const tripResponse = await request('/api/trips', { method: 'POST', cookie, body: { ...plan, budgetCents: 300 } });
  const { trip } = await tripResponse.json();
  const endpoint = `/api/trips/${trip.id}/expenses`;
  const food = { category: 'Food', description: 'Trail snacks' };

  const first = await request(endpoint, { method: 'POST', cookie, body: { ...food, amount: '1.005' } });
  assert.equal(first.status, 201);
  const { expense } = await first.json();
  assert.deepEqual(expense, { id: expense.id, ...food, amountCents: 101 });
  assert.equal(db.prepare('SELECT amount FROM expenses WHERE id = ?').get(expense.id).amount, 101);
  const second = await request(endpoint, {
    method: 'POST', cookie, body: { category: 'Transportation', description: 'Shuttle', amount: '1.9949' }
  });
  assert.equal(second.status, 201);
  assert.equal((await second.json()).expense.amountCents, 199);

  const listResponse = await request(endpoint, { cookie });
  assert.equal(listResponse.status, 200);
  const list = await listResponse.json();
  assert.equal(list.expenses.length, 2);
  assert.equal(list.summary.totalExpensesCents, 300);
  assert.equal(list.summary.remainingBudgetCents, 0);
  assert.equal(list.summary.usagePercent, 100);
  assert.equal(list.summary.overBudget, false);
  assert.deepEqual(list.summary.breakdown.map(({ amountCents }) => amountCents), [0, 101, 199, 0, 0]);
  const summaryResponse = await request(`${endpoint}/summary`, { cookie });
  assert.equal(summaryResponse.status, 200);
  assert.deepEqual(await summaryResponse.json(), { summary: list.summary });

  const itemPath = `${endpoint}/${expense.id}`;
  const edit = await request(itemPath, {
    method: 'PUT', cookie, body: { category: 'Other expenses', description: 'Revised', amountCents: 250 }
  });
  assert.equal(edit.status, 200);
  const updated = await edit.json();
  assert.equal(updated.expense.description, 'Revised');
  assert.equal(updated.summary.totalExpensesCents, 449);
  assert.equal(updated.summary.remainingBudgetCents, -149);
  assert.equal(updated.summary.usagePercent, 149.7);
  assert.equal(updated.summary.overBudget, true);
  assert.deepEqual(updated.summary.breakdown.map(({ amountCents }) => amountCents), [0, 0, 199, 0, 250]);
  assert.match(await (await request('/dashboard', { cookie })).text(), /data-stat="expenses" class="stat-detail">\$4\.49 in planned expenses/);

  const deleted = await request(itemPath, { method: 'DELETE', cookie });
  assert.equal(deleted.status, 200);
  const afterDelete = await deleted.json();
  assert.equal(afterDelete.expenses.length, 1);
  assert.equal(afterDelete.summary.totalExpensesCents, 199);
  assert.equal(afterDelete.summary.remainingBudgetCents, 101);
  assert.equal(afterDelete.summary.overBudget, false);
  assert.equal((await request(itemPath, { method: 'DELETE', cookie })).status, 404);
});

test('handles a zero planned budget and rejects invalid expense input', async (context) => {
  const { request, register } = await setup(context);
  const cookie = await register('account');
  const tripResponse = await request('/api/trips', { method: 'POST', cookie, body: { ...plan, budgetCents: 0 } });
  const { trip } = await tripResponse.json();
  const endpoint = `/api/trips/${trip.id}/expenses`;
  const getSummary = async () => (await (await request(`${endpoint}/summary`, { cookie })).json()).summary;
  const empty = await getSummary();
  assert.equal(empty.usagePercent, 0);
  assert.equal(empty.overBudget, false);
  const valid = { category: 'Food', description: 'Snacks', amount: '0.01' };
  for (const fields of [
    { category: 'Lodging' }, { description: '   ' }, { description: 'a'.repeat(201) },
    { amount: '-0.01' }, { amount: 'NaN' }, { amount: '1e2' }, { amount: '2.' },
    { amount: '9999999.995' }, { amount: 1.23 },
    { amount: undefined, amountCents: -1 }, { amount: undefined, amountCents: 1.5 }
  ]) {
    const result = await request(endpoint, { method: 'POST', cookie, body: { ...valid, ...fields } });
    assert.equal(result.status, 400, JSON.stringify(fields));
  }
  assert.equal((await getSummary()).totalExpensesCents, 0);
  assert.equal((await request(endpoint, { method: 'POST', cookie, body: valid })).status, 201);
  const positive = await getSummary();
  assert.equal(positive.usagePercent, null);
  assert.equal(positive.remainingBudgetCents, -1);
  assert.equal(positive.overBudget, true);
});

test('prevents guest and cross-account expense and budget access', async (context) => {
  const { request, register } = await setup(context);
  const [owner, other] = await Promise.all([register('owner'), register('other')]);
  const createTrip = async (cookie) => (await (await request('/api/trips', { method: 'POST', cookie, body: plan })).json()).trip;
  const [trip, otherTrip] = await Promise.all([createTrip(owner), createTrip(other)]);
  const endpoint = `/api/trips/${trip.id}/expenses`;
  const body = { category: 'Food', description: 'Snacks', amountCents: 500 };
  const saved = await request(endpoint, { method: 'POST', cookie: owner, body });
  const { expense } = await saved.json();
  const item = `${endpoint}/${expense.id}`;
  assert.equal((await request(endpoint)).status, 401);
  for (const [path, method] of [
    [endpoint, 'GET'], [`${endpoint}/summary`, 'GET'], [endpoint, 'POST'],
    [item, 'PUT'], [item, 'DELETE'],
    [`/api/trips/${otherTrip.id}/expenses/${expense.id}`, 'PUT'],
    [`/api/trips/${otherTrip.id}/expenses/${expense.id}`, 'DELETE']
  ]) {
    const response = await request(path, { method, cookie: other, body: ['POST', 'PUT'].includes(method) ? body : undefined });
    assert.equal(response.status, 404);
  }
  assert.deepEqual((await (await request(endpoint, { cookie: owner })).json()).expenses, [expense]);
});

test('recommends relevant gear for each saved trip type and refreshes after edits', async (context) => {
  const { request, register } = await setup(context);
  const cookie = await register('hiker');
  const created = await request('/api/trips', { method: 'POST', cookie, body: plan });
  const { trip } = await created.json();
  const tripPath = `/api/trips/${trip.id}`;
  for (const [tripType, profile, expected] of [
    ['Day hike', 'Day hike', 'Daypack'],
    ['Backpacking', 'Backpacking', 'Overnight backpack'],
    ['Camping', 'Camping', 'Camp lantern'],
    ['mountaineering', 'Mountaineering', 'Climbing helmet'],
    ['Other', 'Other', 'Emergency whistle'],
    ['Trail photography', 'Other', 'Emergency whistle'],
    ['Hiking and camping', 'Camping', 'Camp lantern']
  ]) {
    assert.equal((await request(tripPath, { method: 'PUT', cookie, body: { ...plan, tripType } })).status, 200);
    const response = await request(`${tripPath}/gear/recommendations`, { cookie });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.profile, profile);
    assert.ok(data.recommendations.length >= 8 && data.recommendations.length <= 12);
    assert.ok(data.recommendations.some(({ name }) => name === expected));
    assert.ok(data.recommendations.every(({ description, icon, added }) => description && icon && !added));
  }
});

test('adds one or all recommendations to the checklist without case-insensitive duplicates', async (context) => {
  const { request, register } = await setup(context);
  const cookie = await register('hiker');
  const created = await request('/api/trips', { method: 'POST', cookie, body: { ...plan, tripType: 'Camping' } });
  const { trip } = await created.json();
  const gear = `/api/trips/${trip.id}/gear`;
  const endpoint = `${gear}/recommendations`;
  const manual = await request(gear, { method: 'POST', cookie, body: { name: 'tEnT' } });
  const { item } = await manual.json();
  assert.equal((await request(`${gear}/${item.id}`, { method: 'PATCH', cookie, body: { packed: true } })).status, 200);
  const existing = await (await request(endpoint, { cookie })).json();
  assert.equal(existing.recommendations.find(({ id }) => id === 'tent').added, true);

  const one = await request(endpoint, { method: 'POST', cookie, body: { id: 'lantern' } });
  assert.equal(one.status, 201);
  const { addedItems } = await one.json();
  assert.equal(addedItems.length, 1);
  assert.deepEqual({ name: addedItems[0].name, packed: addedItems[0].packed }, { name: 'Camp lantern', packed: false });
  const repeated = await request(endpoint, { method: 'POST', cookie, body: { id: 'tent' } });
  assert.equal(repeated.status, 200);
  assert.deepEqual(await repeated.json(), { addedItems: [], matchedItems: [{ ...item, packed: true }] });

  const bulk = await Promise.all([1, 2].map(() => request(endpoint, { method: 'POST', cookie, body: { all: true } })));
  assert.deepEqual(bulk.map(({ status }) => status).sort(), [200, 201]);
  const results = await Promise.all(bulk.map((response) => response.json()));
  const count = existing.recommendations.length;
  assert.equal(results.reduce((sum, result) => sum + result.addedItems.length, 0), count - 2);
  const { items } = await (await request(gear, { cookie })).json();
  assert.equal(items.length, count);
  assert.equal(new Set(items.map(({ name }) => name.toLowerCase())).size, count);
  assert.equal(items.filter(({ packed }) => packed).length, 1);

  const dashboard = await (await request('/dashboard', { cookie })).text();
  const percentage = Math.round(100 / count);
  assert.match(dashboard, new RegExp(`data-stat="gear">${percentage}%`));
  assert.match(dashboard, new RegExp(`1 of ${count} items packed`));
  assert.equal((await request(endpoint, { method: 'POST', cookie, body: { id: 'helmet' } })).status, 400);
});

test('requires ownership to read or add trip recommendations', async (context) => {
  const { request, register } = await setup(context);
  const [owner, other] = await Promise.all([register('owner'), register('other')]);
  const created = await request('/api/trips', { method: 'POST', cookie: owner, body: plan });
  const { trip } = await created.json();
  const gear = `/api/trips/${trip.id}/gear`;
  const endpoint = `${gear}/recommendations`;
  assert.equal((await request(endpoint)).status, 401);
  assert.equal((await request(endpoint, { cookie: other })).status, 404);
  for (const body of [{ id: 'map' }, { all: true }]) {
    assert.equal((await request(endpoint, { method: 'POST', cookie: other, body })).status, 404);
  }
  assert.deepEqual(await (await request(gear, { cookie: owner })).json(), { items: [] });
});

test('authenticated pages render shared navigation, escaped account names, and one initially active tab', async (context) => {
  const { request } = await setup(context);
  const signedIn = await request('/api/auth/register', {
    method: 'POST',
    body: { name: 'Sam <Trail>', email: 'sam@example.test', password: 'test-only passphrase' }
  });
  const cookie = signedIn.headers.get('set-cookie').split(';')[0];
  for (const path of ['/dashboard', '/trips', '/trips/new', '/trips/1', '/trips/1/edit']) {
    const response = await request(path, { cookie });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const html = await response.text();
    assert.match(html, /href="\/css\/authenticated\.css"/);
    assert.match(html, /Sam &lt;Trail&gt;/);
    assert.match(html, /data-logout>Log out/);
    assert.doesNotMatch(html, /<!-- (?:authenticated|header):/);
    const current = path === '/dashboard' ? '/dashboard' : '/trips';
    assert.ok(html.includes(`href="${current}" aria-current="page"`));
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
    if (path === '/trips/1') {
      assert.equal((html.match(/role="tab"\s+aria-selected="true"/g) ?? []).length, 1);
      assert.match(html, /id="panel-overview" role="tabpanel" aria-labelledby="tab-overview" tabindex="0">/);
      for (const tab of ['gear', 'budget', 'recommendations']) {
        assert.ok(html.includes(`id="panel-${tab}" role="tabpanel" aria-labelledby="tab-${tab}" tabindex="0" hidden`));
      }
    }
  }
  const landing = await (await request('/')).text();
  assert.doesNotMatch(landing, /authenticated\.css|data-logout/);
});

test('trip imagery stays distinct across trip types and follows the saved type', async (context) => {
  const { tripImage } = require('../public/js/trip-images.mjs');
  const cases = [
    ['Day Hike', '/images/mountain-trail.jpg'],
    ['Backpacking', '/images/alpine-valley.jpg'],
    ['Camping', '/images/forest-camp.jpg'],
    ['Mountaineering', '/images/alpine-summits.jpg'],
    ['Other', '/images/forest-trail.jpg']
  ];
  const { request, register } = await setup(context);
  const cookie = await register('hiker');
  const created = await request('/api/trips', { method: 'POST', cookie, body: plan });
  const { trip } = await created.json();
  const used = new Set();

  for (const [tripType, image] of cases) {
    assert.equal(tripImage(tripType), image);
    assert.ok(!used.has(image));
    used.add(image);
    const asset = await request(image);
    assert.equal(asset.status, 200);
    assert.equal(asset.headers.get('content-type'), 'image/jpeg');
    await asset.arrayBuffer();
    const saved = await request(`/api/trips/${trip.id}`, { method: 'PUT', cookie, body: { ...plan, tripType } });
    assert.equal(saved.status, 200);
    const dashboard = await (await request('/dashboard', { cookie })).text();
    assert.ok(dashboard.includes(`src="${image}"`));
  }
  assert.equal(tripImage(' hiking and Camping '), '/images/forest-camp.jpg');
  assert.equal(tripImage('custom trip type'), '/images/forest-trail.jpg');
});
