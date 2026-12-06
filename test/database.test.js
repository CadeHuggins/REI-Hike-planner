const assert = require('node:assert/strict');
const { test } = require('node:test');
const { openDatabase } = require('../src/database');

test('SQLite enforces foreign keys and cascades trip deletion', (context) => {
  const db = openDatabase(':memory:');
  context.after(() => db.close());

  const { lastInsertRowid: userId } = db.prepare(
    'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'
  ).run('Sam', 'sam@example.test', 'test fixture');
  const insertTrip = db.prepare(`
    INSERT INTO trips (user_id, name, destination, start_date, end_date, trip_type)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  assert.throws(() => insertTrip.run(999, 'Trip', 'Park', '2026-12-06', '2026-12-07', 'Hiking'), /FOREIGN KEY/);
  assert.throws(() => insertTrip.run(userId, 'Trip', 'Park', '2026-02-30', '2026-12-07', 'Hiking'), /CHECK constraint/);
  const { lastInsertRowid: tripId } = insertTrip.run(userId, 'Trip', 'Park', '2026-12-06', '2026-12-07', 'Hiking');
  db.prepare('INSERT INTO gear_items (trip_id, name) VALUES (?, ?)').run(tripId, 'Tent');
  db.prepare('INSERT INTO expenses (trip_id, category, amount) VALUES (?, ?, ?)').run(tripId, 'Food', 500);

  db.prepare('DELETE FROM trips WHERE id = ?').run(tripId);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM gear_items').get().count, 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM expenses').get().count, 0);
});
