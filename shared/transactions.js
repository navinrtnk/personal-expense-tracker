export const expenseCategories = [
  'Food',
  'Housing',
  'Transportation',
  'Entertainment',
  'Other',
]
export const transactionTypes = ['income', 'expense']

export function validateTransaction(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return 'Enter a transaction.'
  const { description, amount, type, category, date } = value
  if (
    typeof description !== 'string' ||
    !description.trim() ||
    description.trim().length > 200
  ) {
    return 'Enter a description between 1 and 200 characters.'
  }
  const cents = amount * 100
  if (
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 1_000_000_000 ||
    Math.abs(cents - Math.round(cents)) > 0.00001
  ) {
    return 'Enter an amount greater than zero with at most two decimal places.'
  }
  if (
    !transactionTypes.includes(type) ||
    !(type === 'income'
      ? category === 'Income'
      : expenseCategories.includes(category))
  ) {
    return 'Choose a category that matches the transaction type.'
  }
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  ) {
    return 'Enter a valid date.'
  }
  return null
}
