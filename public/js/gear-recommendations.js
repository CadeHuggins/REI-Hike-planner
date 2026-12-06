import { apiRequest } from './api.js';
import { showTripError } from './trip-utils.js';

const icons = {
  water: 'M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11Z',
  navigation: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3 6-2 4-4 2 2-4 4-2Z',
  clothing: 'm8 4-5 3 2 5 3-1v9h8v-9l3 1 2-5-5-3a4 4 0 0 1-8 0Z',
  emergency: 'M8 4h8v4h4v8h-4v4H8v-4H4V8h4V4Z',
  shelter: 'm2 19 10-14 10 14H2Zm7 0 3-6 3 6',
  food: 'M6 3v6a3 3 0 0 0 6 0V3M9 3v18m9 0V3c-2 2-3 5-3 9h3'
};

export function createGearRecommendations(tripId, onItemsMatched) {
  const endpoint = `/trips/${tripId}/gear/recommendations`;
  const list = document.querySelector('[data-recommend-list]');
  const template = document.querySelector('[data-recommend-card]');
  const addAll = document.querySelector('[data-recommend-add-all]');
  const status = document.querySelector('[data-recommend-status]');
  const errorMessage = document.querySelector('[data-recommend-error]');
  const profileLabel = document.querySelector('[data-recommend-profile]');
  const cards = [];
  let names = new Set();
  let busy = false;

  function renderButtons() {
    let missing = 0;
    for (const { recommendation, button } of cards) {
      const added = names.has(recommendation.name.toLowerCase());
      if (!added) missing++;
      button.textContent = added ? 'Added' : 'Add to Checklist';
      button.setAttribute('aria-label', added ? `${recommendation.name} added` : `Add ${recommendation.name} to checklist`);
      button.disabled = busy || added;
    }
    addAll.disabled = busy || missing === 0;
  }

  async function add(body) {
    if (busy) return;
    busy = true;
    errorMessage.textContent = '';
    status.textContent = '';
    renderButtons();
    try {
      const { addedItems, matchedItems } = await apiRequest(endpoint, { method: 'POST', body });
      onItemsMatched(matchedItems);
      status.textContent = addedItems.length
        ? `${addedItems.length} ${addedItems.length === 1 ? 'item' : 'items'} added to your checklist.`
        : 'The selected gear is already on your checklist.';
    } catch (error) {
      showTripError(errorMessage, error);
    } finally {
      busy = false;
      renderButtons();
    }
  }

  addAll.addEventListener('click', () => void add({ all: true }));

  function appendCard(recommendation) {
    const card = template.content.firstElementChild.cloneNode(true);
    const button = card.querySelector('button');
    card.querySelector('h3').textContent = recommendation.name;
    card.querySelector('p').textContent = recommendation.description;
    card.querySelector('path').setAttribute('d', icons[recommendation.icon]);
    button.addEventListener('click', () => void add({ id: recommendation.id }));
    cards.push({ recommendation, button });
    list.append(card);
  }

  return {
    update(items) {
      names = new Set(Array.from(items, ({ name }) => name.trim().toLowerCase()));
      renderButtons();
    },

    async load() {
      try {
        const { profile, recommendations } = await apiRequest(endpoint);
        profileLabel.textContent = `Suggestions for ${profile}`;
        profileLabel.hidden = false;
        recommendations.forEach(appendCard);
        addAll.hidden = false;
        renderButtons();
      } catch (error) {
        showTripError(errorMessage, error);
      }
    }
  };
}
