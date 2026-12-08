import { useCallback, useEffect, useState } from 'react'
import './App.css'
import AuthForm from './components/AuthForm'
import Dashboard from './components/Dashboard'
import { api } from './utils/api'

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [signingOut, setSigningOut] = useState(false)
  const expireSession = useCallback(() => {
    setUser(null)
    setNotice('Your session expired. Please sign in again.')
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    api('/auth/me', { signal: controller.signal })
      .then(({ user }) => {
        if (!controller.signal.aborted) setUser(user)
      })
      .catch((error) => {
        if (
          !controller.signal.aborted &&
          error.name !== 'AbortError' &&
          error.status !== 401
        )
          setError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [attempt])

  async function signOut() {
    setSigningOut(true)
    setNotice('')
    try {
      await api('/auth/logout', { method: 'POST' })
      setUser(null)
    } catch (error) {
      setNotice(error.message)
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Personal finance</p>
          <h1>Expense Tracker</h1>
        </div>
        {user && (
          <div className="account-menu">
            <span>{user.email}</span>
            <button type="button" onClick={signOut} disabled={signingOut}>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        )}
      </header>
      {error && (
        <p className="notice form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice form-error" role="alert">
          {notice}
        </p>
      )}
      {loading ? (
        <p role="status">Opening your account…</p>
      ) : user ? (
        <Dashboard key={user.id} onSessionExpired={expireSession} />
      ) : error ? (
        <button type="button" onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </button>
      ) : (
        <AuthForm
          onAuthenticated={(user) => {
            setUser(user)
            setNotice('')
          }}
        />
      )}
    </div>
  )
}

export default App
