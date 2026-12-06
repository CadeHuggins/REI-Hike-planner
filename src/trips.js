const { Router } = require('express');
const { requireAuth } = require('./auth');
const { expenseRouter } = require('./expenses');
const { gearRouter } = require('./gear');

const MAX_BUDGET_CENTS = 999999999;
const tripColumns = `
  id, name, destination, start_date AS startDate, end_date AS endDate,
  trip_type AS tripType, description, budget AS budgetCents
`;

function isTripDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateTrip(body) {
  const trip = {};
  for (const [key, label, max] of [
    ['name', 'Trip name', 100],
    ['destination', 'Destination', 150],
    ['tripType', 'Trip type', 50]
  ]) {
    const value = typeof body?.[key] === 'string' ? body[key].trim() : '';
    if (!value || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) {
      return { error: `${label} must be between 1 and ${max} characters and contain no control characters.` };
    }
    trip[key] = value;
  }

  const { startDate, endDate, description = '', budgetCents = 0 } = body;
  if (!isTripDate(startDate) || !isTripDate(endDate)) return { error: 'Enter valid start and end dates.' };
  if (endDate < startDate) return { error: 'End date must be on or after the start date.' };
  if (typeof description !== 'string' || description.length > 1500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(description)) {
    return { error: 'Description must be 1,500 characters or fewer and contain no unusual control characters.' };
  }
  if (!Number.isSafeInteger(budgetCents) || budgetCents < 0 || budgetCents > MAX_BUDGET_CENTS) {
    return { error: 'Enter a budget between $0.00 and $9,999,999.99.' };
  }

  return { trip: { ...trip, startDate, endDate, description: description.trim(), budgetCents } };
}

function tripRouter(db) {
  const router = Router();
  const list = db.prepare(`
    SELECT ${tripColumns} FROM trips WHERE user_id = ? ORDER BY start_date DESC, id DESC
  `);
  const find = db.prepare(`
    SELECT ${tripColumns} FROM trips WHERE id = ? AND user_id = ?
  `);
  const insert = db.prepare(`
    INSERT INTO trips (user_id, name, destination, start_date, end_date, trip_type, description, budget)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${tripColumns}
  `);
  const update = db.prepare(`
    UPDATE trips SET name = ?, destination = ?, start_date = ?, end_date = ?, trip_type = ?, description = ?, budget = ?
    WHERE id = ? AND user_id = ? RETURNING ${tripColumns}
  `);
  const remove = db.prepare('DELETE FROM trips WHERE id = ? AND user_id = ?');

  function tripValues({ name, destination, startDate, endDate, tripType, description, budgetCents }) {
    return [name, destination, startDate, endDate, tripType, description, budgetCents];
  }

  function notFound(response) {
    return response.status(404).json({ error: 'Trip not found.' });
  }

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.use(requireAuth);
  router.param('id', (request, response, next, value) => {
    const id = Number(value);
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) return notFound(response);
    request.tripId = id;
    next();
  });
  router.use('/:id/gear', gearRouter(db));
  router.use('/:id/expenses', expenseRouter(db));

  router.get('/', (request, response) => {
    response.json({ trips: list.all(request.session.userId) });
  });

  router.post('/', (request, response) => {
    const { error, trip } = validateTrip(request.body);
    if (error) return response.status(400).json({ error });
    const saved = insert.get(request.session.userId, ...tripValues(trip));
    response.location(`/api/trips/${saved.id}`).status(201).json({ trip: saved });
  });

  router.get('/:id', (request, response) => {
    const trip = find.get(request.tripId, request.session.userId);
    if (!trip) return notFound(response);
    response.json({ trip });
  });

  router.put('/:id', (request, response) => {
    const { error, trip } = validateTrip(request.body);
    if (error) return response.status(400).json({ error });
    const saved = update.get(...tripValues(trip), request.tripId, request.session.userId);
    if (!saved) return notFound(response);
    response.json({ trip: saved });
  });

  router.delete('/:id', (request, response) => {
    if (!remove.run(request.tripId, request.session.userId).changes) return notFound(response);
    response.sendStatus(204);
  });

  return router;
}

module.exports = { tripRouter };
