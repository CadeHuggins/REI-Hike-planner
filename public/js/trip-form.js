import { applyTripScenery, showTripError, tripId, tripRequest } from './trip-utils.js';
import './authenticated-header.js';

const id = tripId();
const editing = id.toLowerCase() !== 'new';
const form = document.querySelector('[data-trip-form]');
const heading = document.querySelector('[data-title]');
const errorMessage = document.querySelector('[data-error]');
const save = document.querySelector('[data-save]');
const startDate = form.elements.startDate;
const endDate = form.elements.endDate;

function setEndDateMinimum() {
  endDate.min = startDate.value || '0001-01-01';
}
startDate.addEventListener('input', setEndDateMinimum);

async function prepareForm() {
  heading.textContent = editing ? 'Edit trip' : 'Create a trip';
  save.textContent = editing ? 'Save changes' : 'Create trip';
  try {
    if (editing) {
      const { trip } = await tripRequest(id);
      applyTripScenery(trip.tripType);
      for (const key of ['name', 'destination', 'startDate', 'endDate', 'tripType', 'description']) {
        form.elements[key].value = trip[key];
      }
      form.elements.budget.value = (trip.budgetCents / 100).toFixed(2);
      setEndDateMinimum();
      document.querySelectorAll('[data-cancel]').forEach((link) => { link.href = `/trips/${trip.id}`; });
      document.querySelector('.back-link').textContent = '← Trip details';
    }
    form.hidden = false;
  } catch (error) {
    showTripError(errorMessage, error);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (save.disabled) return;
  errorMessage.textContent = '';
  save.disabled = true;
  const { budget, ...fields } = Object.fromEntries(new FormData(form));
  const [dollars = '', cents = ''] = budget.split('.');
  const budgetCents = Number(dollars) * 100 + Number(cents.padEnd(2, '0'));
  try {
    const { trip } = await tripRequest(editing ? id : null, {
      method: editing ? 'PUT' : 'POST',
      body: { ...fields, budgetCents }
    });
    location.replace(`/trips/${trip.id}`);
  } catch (error) {
    showTripError(errorMessage, error);
    save.disabled = false;
  }
});

void prepareForm();
