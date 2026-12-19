import { newEntity } from './entity.js'
import { insertItem, patchItem, removeWhere } from './storage.js'

/** Add a Burn Rate entry from validated values (see validateExpenseInput). Typed in by hand, so `source` is 'manual'. */
export async function createExpense(values) {
  return insertItem('expenses', newEntity({ note: '', ...values, source: 'manual' }))
}

/** Update an entry's name, amount, date or note. Resolves with the updated entry. */
export async function updateExpense(expenseId, values) {
  return patchItem('expenses', expenseId, values)
}

export async function deleteExpense(expenseId) {
  return removeWhere('expenses', (expense) => expense.id === expenseId)
}
