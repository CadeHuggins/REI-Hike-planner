const { Router } = require('express');
const { recommendationsFor, equipmentKey } = require('./recommendations');

function equipmentName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  return name && name.length <= 100 && !/[\u0000-\u001f\u007f]/.test(name) ? name : null;
}

function gearItem({ id, name, packed }) {
  return { id, name, packed: Boolean(packed) };
}

function gearRouter(db) {
  const router = Router();
  const ownedTrip = db.prepare('SELECT trip_type FROM trips WHERE id = ? AND user_id = ?');
  const list = db.prepare(`
    SELECT g.id, g.name, g.packed FROM gear_items g JOIN trips t ON t.id = g.trip_id
    WHERE t.id = ? AND t.user_id = ? ORDER BY g.id
  `);
  const insert = db.prepare(`
    INSERT INTO gear_items (trip_id, name)
    SELECT id, ? FROM trips WHERE id = ? AND user_id = ? RETURNING id, name, packed
  `);
  const ownedItem = `
    id = ? AND trip_id = ? AND trip_id IN (SELECT id FROM trips WHERE user_id = ?)
  `;
  const update = db.prepare(`
    UPDATE gear_items SET name = COALESCE(?, name), packed = COALESCE(?, packed)
    WHERE ${ownedItem} RETURNING id, name, packed
  `);
  const remove = db.prepare(`DELETE FROM gear_items WHERE ${ownedItem}`);

  function invalidName(response) {
    return response.status(400).json({ error: 'Enter an equipment name between 1 and 100 characters without control characters.' });
  }

  function missingItem(response) {
    return response.status(404).json({ error: 'Equipment item not found.' });
  }

  router.use((request, response, next) => {
    if (!ownedTrip.get(request.tripId, request.session.userId)) {
      return response.status(404).json({ error: 'Trip not found.' });
    }
    next();
  });

  router.param('itemId', (request, response, next, value) => {
    const id = Number(value);
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) return missingItem(response);
    request.gearItemId = id;
    next();
  });

  router.get('/', (request, response) => {
    const items = list.all(request.tripId, request.session.userId).map(gearItem);
    response.json({ items });
  });

  router.get('/recommendations', (request, response) => {
    const { tripId, session: { userId } } = request;
    const trip = ownedTrip.get(tripId, userId);
    if (!trip) return response.status(404).json({ error: 'Trip not found.' });
    const { profile, recommendations } = recommendationsFor(trip.trip_type);
    const names = new Set(list.all(tripId, userId).map(({ name }) => equipmentKey(name)));
    response.json({
      profile,
      recommendations: recommendations.map((item) => ({ ...item, added: names.has(equipmentKey(item.name)) }))
    });
  });

  router.post('/recommendations', (request, response) => {
    const { tripId, session: { userId } } = request;
    const { id, all } = request.body ?? {};
    const single = typeof id === 'string' && all === undefined;
    const bulk = all === true && id === undefined;
    if (!single && !bulk) {
      return response.status(400).json({ error: 'Choose one recommendation or request all recommended gear.' });
    }

    // Keep duplicate checks and inserts in the same write transaction across requests.
    db.exec('BEGIN IMMEDIATE');
    let addedItems;
    let matchedItems;
    try {
      const trip = ownedTrip.get(tripId, userId);
      if (!trip) {
        db.exec('ROLLBACK');
        return response.status(404).json({ error: 'Trip not found.' });
      }
      const { recommendations } = recommendationsFor(trip.trip_type);
      const selected = bulk ? recommendations : recommendations.filter((item) => item.id === id);
      if (!selected.length) {
        db.exec('ROLLBACK');
        return response.status(400).json({ error: 'This item is unavailable for the saved trip type. Refresh the trip to see its recommendations.' });
      }
      const existing = new Map(list.all(tripId, userId).map((item) => [equipmentKey(item.name), item]));
      addedItems = [];
      matchedItems = selected.map(({ name }) => {
        const key = equipmentKey(name);
        let item = existing.get(key);
        if (!item) {
          item = insert.get(name, tripId, userId);
          existing.set(key, item);
          addedItems.push(gearItem(item));
        }
        return gearItem(item);
      });
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    response.status(addedItems.length ? 201 : 200).json({ addedItems, matchedItems });
  });

  router.post('/', (request, response) => {
    const name = equipmentName(request.body?.name);
    if (!name) return invalidName(response);
    const saved = insert.get(name, request.tripId, request.session.userId);
    if (!saved) return response.status(404).json({ error: 'Trip not found.' });
    response.location(`/api/trips/${request.tripId}/gear/${saved.id}`).status(201).json({ item: gearItem(saved) });
  });

  router.patch('/:itemId', (request, response) => {
    const { name, packed } = request.body ?? {};
    if (name === undefined && packed === undefined) {
      return response.status(400).json({ error: 'Provide an equipment name or packed status to update.' });
    }
    const normalizedName = name === undefined ? null : equipmentName(name);
    if (name !== undefined && normalizedName === null) return invalidName(response);
    if (packed !== undefined && typeof packed !== 'boolean') {
      return response.status(400).json({ error: 'Packed status must be true or false.' });
    }
    const item = update.get(
      normalizedName, packed === undefined ? null : Number(packed),
      request.gearItemId, request.tripId, request.session.userId
    );
    if (!item) return missingItem(response);
    response.json({ item: gearItem(item) });
  });

  router.delete('/:itemId', (request, response) => {
    if (!remove.run(request.gearItemId, request.tripId, request.session.userId).changes) {
      return missingItem(response);
    }
    response.sendStatus(204);
  });

  return router;
}

module.exports = { gearRouter };
