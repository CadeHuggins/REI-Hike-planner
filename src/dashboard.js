const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { escapeHtml } = require('./authenticated-view');
const { tripImage } = require('../public/js/trip-images.mjs');

const template = readFileSync(join(__dirname, 'views', 'dashboard.html'), 'utf8');
const emptyTrips = `
  <div class="empty-state">
    <span class="feature-icon"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 18 7-11 4 6 3-4 6 9H2Z"/><path d="m7 10 2 2 2-2"/></svg></span>
    <h3>No upcoming trips</h3>
    <p>Upcoming and in-progress trips will appear here.</p>
  </div>`;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const tripDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function packingPercent(packed, total) {
  return total ? Math.round(100 * packed / total) : 0;
}

function renderTrip(trip) {
  const image = tripImage(trip.trip_type);
  const dates = tripDate.formatRange(new Date(trip.start_date), new Date(trip.end_date));
  const packing = trip.gearCount ? `
    <progress value="${trip.packedCount}" max="${trip.gearCount}"
      aria-label="Packing progress for ${escapeHtml(trip.name)}"></progress>` : '';

  return `
    <article class="trip-card">
      <img src="${image}" alt="" loading="lazy">
      <div class="trip-card-details">
        <p class="trip-type">${escapeHtml(trip.trip_type)}</p>
        <h3><a href="/trips/${trip.id}">${escapeHtml(trip.name)}</a></h3>
        <p>${escapeHtml(trip.destination)}<br>${escapeHtml(dates)}</p>
        <div class="packing">
          <p>${trip.gearCount ? `${trip.packedCount} of ${trip.gearCount} items packed · ${packingPercent(trip.packedCount, trip.gearCount)}%` : 'No gear items yet · 0% packed'}</p>
          ${packing}
        </div>
      </div>
    </article>`;
}

function createDashboard(db) {
  const upcomingTrips = db.prepare(`
    SELECT t.id, t.name, t.destination, t.start_date, t.end_date, t.trip_type, t.budget,
           COUNT(g.id) AS gearCount, COALESCE(SUM(g.packed), 0) AS packedCount,
           (SELECT COALESCE(SUM(e.amount), 0) FROM expenses e WHERE e.trip_id = t.id) AS expenseTotal
    FROM trips t
    LEFT JOIN gear_items g ON g.trip_id = t.id
    WHERE t.user_id = ? AND t.end_date >= date('now', 'localtime')
    GROUP BY t.id
    ORDER BY t.start_date, t.id
  `);

  return (userId) => {
    const trips = upcomingTrips.all(userId);
    const total = (column) => trips.reduce((sum, trip) => sum + trip[column], 0);
    const packed = total('packedCount');
    const gear = total('gearCount');
    const fields = {
      tripCount: trips.length,
      gearProgress: `${packingPercent(packed, gear)}%`,
      gearDetails: gear ? `${packed} of ${gear} items packed` : 'No gear items yet',
      budgets: money.format(total('budget') / 100),
      expenses: `${money.format(total('expenseTotal') / 100)} in planned expenses`,
      trips: trips.length ? `<div class="trip-grid">${trips.map(renderTrip).join('')}</div>` : emptyTrips
    };
    return template.replace(/<!-- dashboard:(\w+) -->/g, (_match, name) => {
      if (!Object.hasOwn(fields, name)) throw new Error(`Unknown dashboard field: ${name}`);
      return fields[name];
    });
  };
}

module.exports = { createDashboard };
