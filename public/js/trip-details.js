import { applyTripScenery, showTripError, tripBudget, tripDates, tripId, tripRequest } from './trip-utils.js';
import { loadGearChecklist } from './gear-checklist.js';
import { loadBudget } from './expenses.js';
import './authenticated-header.js';
import { setupTripTabs } from './trip-tabs.js';

const id = tripId();
const panel = document.querySelector('[data-trip]');
const dialog = document.querySelector('dialog');
const confirmDelete = document.querySelector('[data-confirm-delete]');
const deleteError = document.querySelector('[data-delete-error]');
const overviewPacking = document.querySelector('[data-overview-packing]');
const overviewExpenses = document.querySelector('[data-overview-expenses]');
const overviewRemaining = document.querySelector('[data-overview-remaining]');

setupTripTabs(document.querySelector('[role="tablist"]'));

async function showTrip() {
  try {
    const { trip } = await tripRequest(id);
    document.querySelector('[data-title]').textContent = trip.name;
    document.querySelector('[data-trip-type]').textContent = trip.tripType;
    document.querySelector('[data-destination]').textContent = trip.destination;
    document.querySelector('[data-dates]').textContent = tripDates(trip);
    document.querySelector('[data-budget]').textContent = tripBudget(trip.budgetCents);
    document.querySelector('[data-description]').textContent = trip.description || 'No description yet.';
    const days = (Date.parse(trip.endDate) - Date.parse(trip.startDate)) / 86400000 + 1;
    document.querySelector('[data-duration]').textContent = `${days} ${days === 1 ? 'day' : 'days'}`;
    applyTripScenery(trip.tripType);
    document.querySelector('[data-edit]').href = `/trips/${trip.id}/edit`;
    document.title = `${trip.name} | REI Hike Planner`;
    panel.hidden = false;
    void loadGearChecklist(trip.id, ({ packed, total, percentage }) => {
      overviewPacking.textContent = `${percentage}% · ${packed} of ${total} items`;
    });
    void loadBudget(trip.id, ({ plannedBudgetCents, totalExpensesCents, remainingBudgetCents, overBudget }) => {
      document.querySelector('[data-budget]').textContent = tripBudget(plannedBudgetCents);
      overviewExpenses.textContent = tripBudget(totalExpensesCents);
      overviewRemaining.textContent = tripBudget(remainingBudgetCents);
      overviewRemaining.classList.toggle('over-budget', overBudget);
    });
  } catch (error) {
    showTripError(document.querySelector('[data-error]'), error);
  }
}

document.querySelector('[data-delete]').addEventListener('click', () => {
  deleteError.textContent = '';
  dialog.showModal();
});
confirmDelete.addEventListener('click', async () => {
  if (confirmDelete.disabled) return;
  confirmDelete.disabled = true;
  deleteError.textContent = '';
  try {
    await tripRequest(id, { method: 'DELETE' });
    location.replace('/trips');
  } catch (error) {
    showTripError(deleteError, error);
    confirmDelete.disabled = false;
  }
});

void showTrip();
