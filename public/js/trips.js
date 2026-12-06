import { showTripError, tripDates, tripRequest } from './trip-utils.js';
import { tripImage } from './trip-images.mjs';
import './authenticated-header.js';

const list = document.querySelector('[data-trips]');

async function showTrips() {
  try {
    const { trips } = await tripRequest();
    for (const trip of trips) {
      const row = document.createElement('li');
      const image = document.createElement('img');
      image.src = tripImage(trip.tripType);
      image.alt = '';
      image.loading = 'lazy';
      const details = document.createElement('div');
      const link = document.createElement('a');
      link.href = `/trips/${trip.id}`;
      link.className = 'text-link';
      link.textContent = trip.name;
      const info = document.createElement('p');
      info.textContent = `${trip.destination} · ${tripDates(trip)}`;
      details.append(link, info);
      row.append(image, details);
      list.append(row);
    }
    list.hidden = !trips.length;
    document.querySelector('[data-empty]').hidden = Boolean(trips.length);
  } catch (error) {
    showTripError(document.querySelector('[data-error]'), error);
  }
}

void showTrips();
