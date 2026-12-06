import { apiRequest } from './api.js';
import { showTripError } from './trip-utils.js';
import { createGearRecommendations } from './gear-recommendations.js';

export async function loadGearChecklist(tripId, onProgress) {
  const request = (options, itemId) => apiRequest(`/trips/${tripId}/gear${itemId ? `/${itemId}` : ''}`, options);
  const content = document.querySelector('[data-gear-content]');
  const errorMessage = document.querySelector('[data-gear-error]');
  const addForm = document.querySelector('[data-gear-add]');
  const addButton = addForm.querySelector('button');
  const list = document.querySelector('[data-gear-list]');
  const rowTemplate = document.querySelector('[data-gear-row]');
  const empty = document.querySelector('[data-gear-empty]');
  const counts = document.querySelector('[data-gear-counts]');
  const percent = document.querySelector('[data-gear-percent]');
  const progress = document.querySelector('[data-gear-progress]');
  const items = new Map();
  const recommendations = createGearRecommendations(tripId, (matchedItems) => {
    for (const item of matchedItems) {
      if (!items.has(item.id)) appendItem(item);
    }
    updateProgress();
  });

  function updateProgress() {
    const total = items.size;
    const packed = Array.from(items.values()).filter((item) => item.packed).length;
    const percentage = total ? Math.round(100 * packed / total) : 0;
    counts.textContent = `${packed} of ${total} items packed`;
    percent.textContent = `${percentage}%`;
    progress.value = percentage;
    onProgress({ packed, total, percentage });
    empty.hidden = total !== 0;
    list.hidden = total === 0;
    recommendations.update(items.values());
  }

  function appendItem(item) {
    items.set(item.id, item);
    const row = rowTemplate.content.firstElementChild.cloneNode(true);
    const checkbox = row.querySelector('[data-packed]');
    const label = row.querySelector('[data-name]');
    const editButton = row.querySelector('[data-gear-edit]');
    const deleteButton = row.querySelector('[data-gear-delete]');
    const editForm = row.querySelector('.gear-edit');
    const nameInput = editForm.elements.name;
    const saveButton = editForm.querySelector('[type="submit"]');
    const cancelButton = row.querySelector('[data-gear-cancel]');

    function setBusy(busy) {
      for (const control of [checkbox, deleteButton, nameInput, saveButton, cancelButton]) {
        control.disabled = busy;
      }
      editButton.disabled = busy || !editForm.hidden;
    }

    function updateRow() {
      label.textContent = item.name;
      editButton.setAttribute('aria-label', `Edit ${item.name}`);
      deleteButton.setAttribute('aria-label', `Delete ${item.name}`);
      checkbox.checked = item.packed;
    }

    function closeEditor() {
      editForm.hidden = true;
      editButton.disabled = false;
      editButton.focus();
    }

    editButton.addEventListener('click', () => {
      nameInput.value = item.name;
      editForm.hidden = false;
      editButton.disabled = true;
      nameInput.focus();
    });
    cancelButton.addEventListener('click', closeEditor);
    editForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (saveButton.disabled) return;
      errorMessage.textContent = '';
      const name = nameInput.value;
      setBusy(true);
      try {
        const { item: saved } = await request({ method: 'PATCH', body: { name } }, item.id);
        item.name = saved.name;
        updateRow();
        recommendations.update(items.values());
        closeEditor();
      } catch (error) {
        showTripError(errorMessage, error);
      } finally {
        setBusy(false);
      }
    });

    checkbox.addEventListener('change', async () => {
      const previous = item.packed;
      errorMessage.textContent = '';
      const restoreFocus = document.activeElement === checkbox;
      setBusy(true);
      item.packed = checkbox.checked;
      updateProgress();
      try {
        const { item: saved } = await request({ method: 'PATCH', body: { packed: item.packed } }, item.id);
        item.packed = saved.packed;
      } catch (error) {
        item.packed = previous;
        showTripError(errorMessage, error);
      } finally {
        updateRow();
        updateProgress();
        setBusy(false);
        if (restoreFocus && document.activeElement === document.body) checkbox.focus();
      }
    });

    deleteButton.addEventListener('click', async () => {
      errorMessage.textContent = '';
      setBusy(true);
      try {
        await request({ method: 'DELETE' }, item.id);
        items.delete(item.id);
        row.remove();
        updateProgress();
        addForm.elements.name.focus();
      } catch (error) {
        showTripError(errorMessage, error);
        setBusy(false);
      }
    });

    updateRow();
    list.append(row);
  }

  try {
    const result = await request();
    result.items.forEach(appendItem);
    updateProgress();
    content.hidden = false;
    void recommendations.load();
  } catch (error) {
    showTripError(errorMessage, error);
    return;
  }

  addForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (addButton.disabled) return;
    errorMessage.textContent = '';
    addButton.disabled = true;
    const input = addForm.elements.name;
    const name = input.value;
    try {
      const { item } = await request({ method: 'POST', body: { name } });
      appendItem(item);
      updateProgress();
      if (input.value === name) input.value = '';
      input.focus();
    } catch (error) {
      showTripError(errorMessage, error);
    } finally {
      addButton.disabled = false;
    }
  });
}
