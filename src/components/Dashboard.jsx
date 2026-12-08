import { useEffect, useState } from 'react'
import DeleteConfirmation from './DeleteConfirmation'
import FilterBar from './FilterBar'
import Summary from './Summary'
import TransactionForm from './TransactionForm'
import TransactionList from './TransactionList'
import { api } from '../utils/api'

export default function Dashboard({ onSessionExpired }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState({ type: 'all', category: 'all', page: 1 })
  const [revision, setRevision] = useState(0)
  const [activeFormType, setActiveFormType] = useState(null)
  const [transactionToEdit, setTransactionToEdit] = useState(null)
  const [transactionToDelete, setTransactionToDelete] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    api(`/transactions?${new URLSearchParams(query)}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setData(data)
      })
      .catch((error) => {
        if (controller.signal.aborted || error.name === 'AbortError') return
        if (error.status === 401) onSessionExpired()
        else setError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [query, revision, onSessionExpired])

  function closeForm() {
    setActiveFormType(null)
    setTransactionToEdit(null)
  }

  async function mutate(path, options) {
    try {
      await api(path, options)
      closeForm()
      setTransactionToDelete(null)
      setQuery((current) => ({ ...current, page: 1 }))
      setRevision((value) => value + 1)
    } catch (error) {
      if (error.status === 401) onSessionExpired()
      else throw error
    }
  }

  function changeType(type) {
    setQuery((current) => ({
      ...current,
      type,
      page: 1,
      category:
        type === 'all' ||
        current.category === 'all' ||
        (type === 'income'
          ? current.category === 'Income'
          : current.category !== 'Income')
          ? current.category
          : 'all',
    }))
  }

  function clearFilters() {
    setQuery({ type: 'all', category: 'all', page: 1 })
  }

  return (
    <main>
      {data && <Summary summary={data.summary} />}
      <div className="content-grid">
        <section
          className="transaction-actions"
          aria-labelledby="actions-heading"
        >
          <div className="section-heading">
            <h2 id="actions-heading">New entry</h2>
            <p>What would you like to record?</p>
          </div>
          <div className="action-buttons">
            <button
              className="income-button"
              type="button"
              onClick={() => setActiveFormType('income')}
            >
              <span aria-hidden="true">+</span>Add Income
            </button>
            <button
              className="expense-button"
              type="button"
              onClick={() => setActiveFormType('expense')}
            >
              <span aria-hidden="true">−</span>Add Expense
            </button>
          </div>
        </section>
        <div>
          <FilterBar
            filters={query}
            onTypeChange={changeType}
            onClear={clearFilters}
            onCategoryChange={(category) =>
              setQuery((current) => ({ ...current, category, page: 1 }))
            }
          />
          {loading ? (
            <p className="notice" role="status">
              Loading transactions…
            </p>
          ) : error ? (
            <div className="notice">
              <p role="alert" className="form-error">
                {error}
              </p>
              <button
                type="button"
                onClick={() => setRevision((value) => value + 1)}
              >
                Try again
              </button>
            </div>
          ) : (
            data && (
              <>
                <TransactionList
                  transactions={data.transactions}
                  totalTransactionCount={data.summary.count}
                  matchingCount={data.total}
                  filters={query}
                  onDeleteRequest={setTransactionToDelete}
                  onEditRequest={setTransactionToEdit}
                  onClearFilters={clearFilters}
                />
                {data.total > data.pageSize && (
                  <nav className="pagination" aria-label="Transaction pages">
                    <button
                      type="button"
                      disabled={data.page === 1}
                      onClick={() =>
                        setQuery((current) => ({
                          ...current,
                          page: data.page - 1,
                        }))
                      }
                    >
                      Previous
                    </button>
                    <span>
                      Page {data.page} of{' '}
                      {Math.ceil(data.total / data.pageSize)}
                    </span>
                    <button
                      type="button"
                      disabled={data.page * data.pageSize >= data.total}
                      onClick={() =>
                        setQuery((current) => ({
                          ...current,
                          page: data.page + 1,
                        }))
                      }
                    >
                      Next
                    </button>
                  </nav>
                )}
              </>
            )
          )}
        </div>
      </div>
      {(activeFormType || transactionToEdit) && (
        <TransactionForm
          transaction={transactionToEdit}
          transactionType={transactionToEdit?.type ?? activeFormType}
          onClose={closeForm}
          onSubmitTransaction={(body) =>
            mutate(
              transactionToEdit
                ? `/transactions/${transactionToEdit.id}`
                : '/transactions',
              { method: transactionToEdit ? 'PUT' : 'POST', body },
            )
          }
        />
      )}
      {transactionToDelete && (
        <DeleteConfirmation
          transaction={transactionToDelete}
          onCancel={() => setTransactionToDelete(null)}
          onConfirm={() =>
            mutate(`/transactions/${transactionToDelete.id}`, {
              method: 'DELETE',
            })
          }
        />
      )}
    </main>
  )
}
