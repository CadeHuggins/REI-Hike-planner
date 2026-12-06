const { Router } = require('express');

const categories = [
  'Gear and equipment', 'Food', 'Transportation', 'Camping and permits', 'Other expenses'
];
const maxAmountCents = 999999999;
const expenseColumns = 'id, category, description, amount AS amountCents';

function readAmount(body) {
  if (body.amountCents !== undefined) {
    return body.amount === undefined && Number.isSafeInteger(body.amountCents) ? body.amountCents : null;
  }
  if (typeof body.amount !== 'string') return null;
  const parts = /^(\d{1,7})(?:\.(\d{1,6}))?$/.exec(body.amount.trim());
  if (!parts) return null;
  const [, dollars, fraction = ''] = parts;
  const padded = fraction.padEnd(3, '0');
  // Round half a cent up using decimal digits instead of floating-point dollars.
  return Number(dollars) * 100 + Number(padded.slice(0, 2)) + Number(padded[2] >= '5');
}

function validateExpense(body) {
  if (!categories.includes(body?.category)) return { error: 'Choose a valid expense category.' };
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!description || description.length > 200 || /[\u0000-\u001f\u007f]/.test(description)) {
    return { error: 'Enter a description between 1 and 200 characters without control characters.' };
  }
  const amountCents = readAmount(body);
  if (amountCents === null || amountCents < 0 || amountCents > maxAmountCents) {
    return { error: 'Enter a valid amount between $0.00 and $9,999,999.99.' };
  }
  return { category: body.category, description, amountCents };
}

function budgetSummary(plannedBudgetCents, expenses) {
  const amounts = new Map(categories.map((category) => [category, 0]));
  let totalExpensesCents = 0;
  for (const { category, amountCents } of expenses) {
    amounts.set(category, amounts.get(category) + amountCents);
    totalExpensesCents += amountCents;
  }
  return {
    plannedBudgetCents,
    totalExpensesCents,
    remainingBudgetCents: plannedBudgetCents - totalExpensesCents,
    usagePercent: plannedBudgetCents
      ? Math.round(totalExpensesCents * 1000 / plannedBudgetCents) / 10
      : totalExpensesCents ? null : 0,
    overBudget: totalExpensesCents > plannedBudgetCents,
    breakdown: Array.from(amounts, ([category, amountCents]) => ({ category, amountCents }))
  };
}

function expenseRouter(db) {
  const router = Router();
  const ownedTrip = db.prepare('SELECT budget FROM trips WHERE id = ? AND user_id = ?');
  const list = db.prepare(`
    SELECT t.budget, e.id, e.category, e.description, e.amount AS amountCents
    FROM trips t LEFT JOIN expenses e ON t.id = e.trip_id
    WHERE t.id = ? AND t.user_id = ? ORDER BY e.id
  `);
  const insert = db.prepare(`
    INSERT INTO expenses (trip_id, category, description, amount)
    SELECT id, ?, ?, ? FROM trips WHERE id = ? AND user_id = ?
    RETURNING ${expenseColumns}
  `);
  const ownedExpense = 'id = ? AND trip_id = ? AND trip_id IN (SELECT id FROM trips WHERE user_id = ?)';
  const update = db.prepare(`
    UPDATE expenses SET category = ?, description = ?, amount = ?
    WHERE ${ownedExpense} RETURNING ${expenseColumns}
  `);
  const remove = db.prepare(`DELETE FROM expenses WHERE ${ownedExpense}`);

  function tripNotFound(response) {
    return response.status(404).json({ error: 'Trip not found.' });
  }

  function expenseNotFound(response) {
    return response.status(404).json({ error: 'Expense not found.' });
  }

  function readBudget(request) {
    const { tripId, session: { userId } } = request;
    const [first, ...rest] = list.all(tripId, userId);
    if (!first) return null;
    const expenses = first.id === null ? [] : [first, ...rest].map(({ id, category, description, amountCents }) => ({
      id, category, description, amountCents
    }));
    return { expenses, summary: budgetSummary(first.budget, expenses) };
  }

  router.use((request, response, next) => {
    if (!ownedTrip.get(request.tripId, request.session.userId)) return tripNotFound(response);
    next();
  });

  router.param('expenseId', (request, response, next, value) => {
    const id = Number(value);
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) return expenseNotFound(response);
    request.expenseId = id;
    next();
  });

  router.get('/', (request, response) => {
    const data = readBudget(request);
    if (!data) return tripNotFound(response);
    response.json(data);
  });

  router.get('/summary', (request, response) => {
    const data = readBudget(request);
    if (!data) return tripNotFound(response);
    response.json({ summary: data.summary });
  });

  router.post('/', (request, response) => {
    const { category, description, amountCents, error } = validateExpense(request.body);
    if (error) return response.status(400).json({ error });
    const expense = insert.get(category, description, amountCents, request.tripId, request.session.userId);
    if (!expense) return tripNotFound(response);
    response.status(201).json({ expense, ...readBudget(request) });
  });

  router.put('/:expenseId', (request, response) => {
    const { category, description, amountCents, error } = validateExpense(request.body);
    if (error) return response.status(400).json({ error });
    const expense = update.get(category, description, amountCents, request.expenseId, request.tripId, request.session.userId);
    if (!expense) return expenseNotFound(response);
    response.json({ expense, ...readBudget(request) });
  });

  router.delete('/:expenseId', (request, response) => {
    if (!remove.run(request.expenseId, request.tripId, request.session.userId).changes) {
      return expenseNotFound(response);
    }
    response.json(readBudget(request));
  });

  return router;
}

module.exports = { expenseRouter };
