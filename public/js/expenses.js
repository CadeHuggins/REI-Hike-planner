import { apiRequest } from './api.js';
import { showTripError, tripBudget } from './trip-utils.js';

export async function loadBudget(tripId, onSummary) {
  const section = document.querySelector('.budget-section');
  const find = (selector) => section.querySelector(selector);
  const content = find('[data-budget-content]');
  const form = find('[data-expense-form]');
  const list = find('[data-expense-list]');
  const errorMessage = find('[data-expense-error]');
  const save = find('[data-expense-save]');
  const cancel = find('[data-expense-cancel]');
  const formTitle = find('[data-expense-form-title]');
  const { category, amount, description } = form.elements;
  const endpoint = `/trips/${tripId}/expenses`;
  let expenses = [];
  let editingId = null;

  function setBusy(busy) {
    for (const control of [...form.elements, ...list.querySelectorAll('button')]) {
      control.disabled = busy;
    }
  }

  function resetForm() {
    editingId = null;
    form.reset();
    formTitle.textContent = 'Add an expense';
    save.textContent = 'Add expense';
    cancel.hidden = true;
  }

  function expenseButton(label, action, expense) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button button-small button-outline';
    if (action === 'delete') button.classList.add('danger-action');
    button.textContent = label;
    button.dataset.expenseAction = action;
    button.dataset.id = expense.id;
    button.setAttribute('aria-label', `${label} ${expense.description}`);
    return button;
  }

  function expenseRow(expense) {
    const row = document.createElement('li');
    row.className = 'expense-row';
    const details = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = expense.description;
    const categoryLabel = document.createElement('p');
    categoryLabel.className = 'expense-category';
    categoryLabel.textContent = expense.category;
    details.append(title, categoryLabel);
    const cost = document.createElement('span');
    cost.className = 'expense-amount';
    cost.textContent = tripBudget(expense.amountCents);
    const actions = document.createElement('div');
    actions.className = 'expense-row-actions';
    actions.append(expenseButton('Edit', 'edit', expense), expenseButton('Delete', 'delete', expense));
    row.append(details, cost, actions);
    return row;
  }

  function render(data) {
    expenses = data.expenses;
    onSummary(data.summary);
    const { plannedBudgetCents, totalExpensesCents, remainingBudgetCents, usagePercent, overBudget, breakdown } = data.summary;
    find('[data-planned]').textContent = tripBudget(plannedBudgetCents);
    find('[data-spent]').textContent = tripBudget(totalExpensesCents);
    find('[data-remaining]').textContent = tripBudget(remainingBudgetCents);
    find('[data-budget-usage]').textContent = usagePercent === null
      ? 'Budget usage unavailable until a planned budget is set.'
      : `${usagePercent}% of budget used`;
    const warning = find('[data-budget-warning]');
    warning.textContent = overBudget ? `Over budget by ${tripBudget(-remainingBudgetCents)}.` : '';
    warning.hidden = !overBudget;
    section.classList.toggle('over-budget', overBudget);
    const progress = find('[data-budget-progress]');
    progress.hidden = usagePercent === null;
    progress.value = Math.min(usagePercent ?? 0, 100);

    find('[data-budget-breakdown]').replaceChildren(...breakdown.map(({ category: name, amountCents }) => {
      const row = document.createElement('div');
      const label = document.createElement('dt');
      label.textContent = name;
      const value = document.createElement('dd');
      value.textContent = tripBudget(amountCents);
      row.append(label, value);
      return row;
    }));
    list.replaceChildren(...expenses.map(expenseRow));
    list.hidden = expenses.length === 0;
    find('[data-expense-empty]').hidden = expenses.length !== 0;
  }

  try {
    const data = await apiRequest(endpoint);
    category.append(...data.summary.breakdown.map(({ category: name }) => new Option(name, name)));
    render(data);
    content.hidden = false;
  } catch (error) {
    showTripError(errorMessage, error);
    return;
  }

  cancel.addEventListener('click', () => {
    resetForm();
    category.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    errorMessage.textContent = '';
    const body = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      const path = editingId ? `${endpoint}/${editingId}` : endpoint;
      const data = await apiRequest(path, { method: editingId ? 'PUT' : 'POST', body });
      render(data);
      resetForm();
      setBusy(false);
      category.focus();
    } catch (error) {
      setBusy(false);
      showTripError(errorMessage, error);
    }
  });

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-expense-action]');
    if (!button || button.disabled) return;
    const id = Number(button.dataset.id);
    errorMessage.textContent = '';

    if (button.dataset.expenseAction === 'edit') {
      const expense = expenses.find((entry) => entry.id === id);
      if (!expense) return;
      editingId = id;
      category.value = expense.category;
      amount.value = (expense.amountCents / 100).toFixed(2);
      description.value = expense.description;
      formTitle.textContent = 'Edit expense';
      save.textContent = 'Save changes';
      cancel.hidden = false;
      category.focus();
      return;
    }

    setBusy(true);
    try {
      const data = await apiRequest(`${endpoint}/${id}`, { method: 'DELETE' });
      render(data);
      if (editingId === id) resetForm();
      setBusy(false);
      (list.querySelector('[data-expense-action="delete"]') ?? category).focus();
    } catch (error) {
      setBusy(false);
      showTripError(errorMessage, error);
    }
  });
}
