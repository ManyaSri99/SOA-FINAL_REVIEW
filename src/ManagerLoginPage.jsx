import { useState } from 'react'
import { authService } from './authService.js'
import './ManagerPages.css'

function ManagerLoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result = await authService.login({ email: email.trim(), password })
      if (String(result.user?.role || result.role || '').toUpperCase() !== 'MANAGER') {
        await authService.logout().catch(() => {})
        throw new Error('This sign-in is for hotel managers only.')
      }
      window.location.assign('/dashboard/manager')
    } catch (loginError) {
      setError(loginError.message || 'Unable to sign in. Check your email and password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="manager-login-page">
      <section className="manager-login-visual">
        <img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1500&q=85" alt="An elegant GrandVista hotel lounge" />
        <div />
        <a className="manager-brand" href="/" aria-label="GrandVista home"><span>G</span><strong>GRANDVISTA<small>HOSPITALITY</small></strong></a>
        <div className="manager-login-copy"><p>GRANDVISTA · OPERATIONS</p><h1>Hospitality,<br />beautifully managed.</h1><span>One considered place for every part of the stay.</span></div>
      </section>
      <section className="manager-login-panel">
        <a className="manager-return-link" href="/">← Back to GrandVista</a>
        <div className="manager-login-form-wrap">
          <p className="manager-kicker">HOTEL MANAGEMENT</p>
          <h2>Manager sign in</h2>
          <p className="manager-login-intro">Use your GrandVista manager account to continue.</p>
          {error && <div className="manager-alert" role="alert">{error}</div>}
          <form onSubmit={submit} className="manager-login-form">
            <label>Email address<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="manager@grandvista.com" required /></label>
            <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" required /></label>
            <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Login'}<span aria-hidden="true">→</span></button>
          </form>
          <p className="manager-access-note">Manager access is restricted to accounts assigned the MANAGER role.</p>
        </div>
        <footer>© 2026 GrandVista Hospitality</footer>
      </section>
    </main>
  )
}

export default ManagerLoginPage