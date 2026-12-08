import { useRef, useState } from 'react'
import {
  expenseCategories,
  validateTransaction,
} from '../../shared/transactions'
import { useModal } from '../hooks/useModal'

function localDate() {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
}

function TransactionForm({
  transaction,
  transactionType,
  onSubmitTransaction,
  onClose,
}) {
  const [formData, setFormData] = useState({
    description: transaction?.description ?? '',
    amount: transaction?.amount.toString() ?? '',
    category:
      transaction?.category ??
      (transactionType === 'income' ? 'Income' : 'Food'),
    date: transaction?.date ?? localDate(),
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const descriptionInputRef = useRef(null)
  const modalRef = useModal(descriptionInputRef, onClose, busy)
  const isIncome = transactionType === 'income'
  const isEditing = Boolean(transaction)
  const formTitle = `${isEditing ? 'Edit' : 'Add'} ${isIncome ? 'Income' : 'Expense'}`

  function handleChange(event) {
    const { name, value } = event.target

    setFormData((currentFormData) => ({
      ...currentFormData,
      [name]: value,
    }))
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return
    const transaction = {
      ...formData,
      description: formData.description.trim(),
      amount: Number(formData.amount),
      type: transactionType,
    }
    const validationError = validateTransaction(transaction)
    if (validationError) {
      setError(validationError)
      return
    }
    setBusy(true)
    setError('')
    try {
      await onSubmitTransaction(transaction)
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="transaction-modal"
        ref={modalRef}
        role="dialog"
        aria-labelledby="modal-heading"
        aria-modal="true"
      >
        <div className="modal-heading">
          <div>
            <p className={isIncome ? 'income-label' : 'expense-label'}>
              {isIncome ? 'Income' : 'Expense'}
            </p>
            <h2 id="modal-heading">{formTitle}</h2>
          </div>
          <button
            className="close-button"
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={busy}
          >
            ×
          </button>
        </div>

        <form className="transaction-entry-form" onSubmit={handleSubmit}>
          <fieldset className="transaction-fields" disabled={busy}>
            <div className="form-field full-width-field">
              <label htmlFor="description">Description</label>
              <input
                id="description"
                name="description"
                maxLength={200}
                placeholder={isIncome ? 'e.g. Paycheck' : 'e.g. Coffee'}
                ref={descriptionInputRef}
                type="text"
                value={formData.description}
                onChange={handleChange}
              />
            </div>

            <div className="form-field">
              <label htmlFor="amount">Amount</label>
              <input
                id="amount"
                min="0.01"
                max="1000000000"
                name="amount"
                placeholder="0.00"
                step="0.01"
                type="number"
                value={formData.amount}
                onChange={handleChange}
              />
            </div>

            <div className="form-field">
              <label htmlFor="category">Category</label>
              <select
                id="category"
                name="category"
                disabled={isIncome}
                value={formData.category}
                onChange={handleChange}
              >
                {(isIncome ? ['Income'] : expenseCategories).map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field full-width-field">
              <label htmlFor="date">Date</label>
              <input
                id="date"
                name="date"
                type="date"
                required
                value={formData.date}
                onChange={handleChange}
              />
            </div>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="modal-actions">
              <button className="cancel-button" type="button" onClick={onClose}>
                Cancel
              </button>
              <button className="save-transaction-button" type="submit">
                {busy ? 'Saving…' : 'Save'}
              </button>
            </div>
          </fieldset>
        </form>
      </section>
    </div>
  )
}

export default TransactionForm
