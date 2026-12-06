import { apiRequest } from './api.js';
import { tripImage } from './trip-images.mjs';

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function tripRequest(id, options) {
  return apiRequest(id ? `/trips/${encodeURIComponent(id)}` : '/trips', options);
}

export function tripId() {
  return location.pathname.split('/')[2] ?? '';
}

export function showTripError(element, error) {
  if (error.status === 401) {
    location.replace('/login');
    return;
  }
  element.textContent = error.message;
  element.focus();
}

export function tripDates({ startDate, endDate }) {
  return dateFormat.formatRange(new Date(startDate), new Date(endDate));
}

export function tripBudget(cents) {
  return moneyFormat.format(cents / 100);
}

export function applyTripScenery(tripType) {
  document.body.style.setProperty('--scenic-photo', `url("${tripImage(tripType)}")`);
}
