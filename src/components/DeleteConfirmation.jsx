import { useRef, useState } from 'react'
import { useModal } from '../hooks/useModal'

function DeleteConfirmation({ transaction, onCancel, onConfirm }) {
  const confirmButtonRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const modalRef = useModal(confirmButtonRef, onCancel, busy)

  async function confirm() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onConfirm()
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="delete-confirmation"
        ref={modalRef}
        role="dialog"
        aria-labelledby="delete-heading"
        aria-describedby="delete-description"
        aria-modal="true"
      >
        <div className="delete-dialog-icon" aria-hidden="true">
          !
        </div>
        <h2 id="delete-heading">Delete transaction?</h2>
        <p id="delete-description">
          Are you sure you want to delete{' '}
          <strong>{transaction.description}</strong>? This action cannot be
          undone.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="delete-dialog-actions">
          <button
            className="cancel-button"
            type="button"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            className="confirm-delete-button"
            type="button"
            ref={confirmButtonRef}
            onClick={confirm}
            disabled={busy}
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default DeleteConfirmation
