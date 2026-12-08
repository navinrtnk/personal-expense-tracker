import { useState } from 'react'
import { api } from '../utils/api'

export default function AuthForm({ onAuthenticated }) {
  const [registering, setRegistering] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { user } = await api(
        `/auth/${registering ? 'register' : 'login'}`,
        {
          method: 'POST',
          body: { email, password },
        },
      )
      onAuthenticated(user)
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-card">
      <h2>{registering ? 'Create your account' : 'Welcome back'}</h2>
      <p>Keep your income and expenses together, wherever you sign in.</p>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={12}
            maxLength={128}
            autoComplete={registering ? 'new-password' : 'current-password'}
            aria-describedby="password-help"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <p id="password-help">Use at least 12 characters.</p>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary-button" type="submit">
            {busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}
          </button>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setRegistering(!registering)
              setPassword('')
              setError('')
            }}
          >
            {registering
              ? 'Already have an account? Sign in'
              : 'New here? Create an account'}
          </button>
        </fieldset>
      </form>
    </main>
  )
}
