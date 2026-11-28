import { useEffect, useState } from 'react'
import Homepage from './Homepage.jsx'
import RoomsPage from './RoomsPage.jsx'
import DestinationsPage from './DestinationsPage.jsx'
import FoodPage from './FoodPage.jsx'
import PaymentPage from './PaymentPage.jsx'
import ManagerDashboard from './ManagerDashboard.jsx'
import CustomerDashboard from './CustomerDashboard.jsx'
import { authService } from './authService.js'
import './AuthPages.css'

const roleRoutes = {
  CUSTOMER: '/dashboard/customer',
  MANAGER: '/dashboard/manager',
  ADMIN: '/dashboard/admin',
}

const dashboardDetails = {
  CUSTOMER: { title: 'Your stays, all in one place.', description: 'View upcoming reservations and revisit the places you love.' },
  MANAGER: { title: 'Your properties, at a glance.', description: 'Keep track of your property activity and guest experience.' },
  ADMIN: { title: 'The GrandVista overview.', description: 'Your administration workspace for the hospitality network.' },
}

function AuthLayout({ children, mode }) {
  return (
    <main className="auth-page">
      <aside className="auth-visual" aria-label="GrandVista palace interior">
        <img src="https://images.unsplash.com/photo-1764072332451-2ec2c0a7a2e5?auto=format&fit=crop&w=1400&q=85" alt="A chandelier-lit palace ballroom" />
        <div className="auth-visual-shade" />
        <a className="auth-brand" href="/" aria-label="GrandVista home"><span className="auth-monogram">G</span><span>GRANDVISTA<small>HOSPITALITY</small></span></a>
        <div className="auth-visual-copy"><p>AN ADDRESS WORTH REMEMBERING</p><h1>Arrive as a guest.<br />Feel like royalty.</h1><span>Exceptional stays begin with a warm welcome.</span></div>
        <span className="auth-visual-caption">GRANDVISTA · HOSPITALITY, CONSIDERED</span>
      </aside>
      <section className="auth-panel">
        <a className="auth-mobile-brand" href="/">GRANDVISTA <span>HOSPITALITY</span></a>
        <div className="auth-content">
          <div className="auth-switch" aria-label="Account access">
            <a className={mode === 'login' ? 'selected' : ''} href="/login">Login</a>
            <a className={mode === 'register' ? 'selected' : ''} href="/register">Create account</a>
          </div>
          {children}
        </div>
        <footer className="auth-panel-footer"><a href="/">← Back to GrandVista</a><span>© 2026 GrandVista Hospitality</span></footer>
      </section>
    </main>
  )
}

function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [password, setPassword] = useState('')
  const [registered] = useState(() => new URLSearchParams(window.location.search).has('registered'))

  async function submit(event) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email')).trim()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Enter a valid email address.')
      return
    }

    if (isRegister) {
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        setError('Use at least 8 characters, including a letter and a number.')
        return
      }
      if (password !== formData.get('confirmPassword')) {
        setError('Your passwords do not match.')
        return
      }
    } else if (!password) {
      setError('Enter your password.')
      return
    }

    setBusy(true)
    try {
      if (isRegister) {
        await authService.register({
          fullName: String(formData.get('fullName')).trim(),
          email,
          phoneNumber: String(formData.get('phoneNumber')).trim(),
          password,
          role: String(formData.get('role') || 'CUSTOMER').toUpperCase(),
        })
        window.location.assign('/login?registered=1')
        return
      }

      const result = await authService.login({ email, password })
      const role = String(result.user?.role || result.role || '').toUpperCase()
      const dashboard = roleRoutes[role]
      if (!dashboard) throw new Error('Your account role could not be verified. Please contact support.')
      window.location.assign(dashboard)
    } catch (submitError) {
      setError(submitError.message || 'We could not complete your request. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout mode={mode}>
      <p className="auth-eyebrow">{isRegister ? 'Your next chapter' : 'Your GrandVista account'}</p>
      <h2>{isRegister ? 'Make yourself at home.' : 'Welcome back.'}</h2>
      <p className="auth-intro">{isRegister ? 'Create an account for stays worth coming back to.' : 'Sign in to pick up where your travels left off.'}</p>
      {registered && !isRegister && <div className="auth-success" role="status">Your account is ready. Sign in to continue.</div>}
      {error && <div className="auth-error" role="alert">{error}</div>}
      <form className="auth-form" onSubmit={submit} noValidate>
        {isRegister && <label>Full name<input name="fullName" type="text" autoComplete="name" placeholder="Your full name" minLength={2} required /></label>}
        <label>Email address<input name="email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" required /></label>
        {isRegister && <label>Phone number<input name="phoneNumber" type="tel" autoComplete="tel" placeholder="+1 555 000 0000" required /></label>}
        {isRegister && <fieldset className="auth-role-field"><legend>Register as</legend><div className="auth-role-options"><label><input type="radio" name="role" value="CUSTOMER" defaultChecked /><span><strong>Customer</strong><small>Book stays and order food</small></span></label><label><input type="radio" name="role" value="MANAGER" /><span><strong>Manager</strong><small>Manage rooms and bookings</small></span></label></div></fieldset>}
        <label>Password<input name="password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder={isRegister ? 'At least 8 characters' : 'Your password'} minLength={isRegister ? 8 : undefined} value={password} onChange={(event) => setPassword(event.target.value)} required />{isRegister && <small className="auth-hint">At least 8 characters, including a letter and a number.</small>}</label>
        {isRegister && <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" placeholder="Enter your password again" minLength={8} required /></label>}
        {!isRegister && <div className="auth-options"><a href="mailto:stay@grandvista.com?subject=Password%20reset">Need help signing in?</a></div>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Login'}<span aria-hidden="true">→</span></button>
      </form>
      <p className="auth-switch-prompt">{isRegister ? 'Already have an account?' : 'New to GrandVista?'} <a href={isRegister ? '/login' : '/register'}>{isRegister ? 'Login' : 'Create an account'}</a></p>
    </AuthLayout>
  )
}

function RoleDashboard({ expectedRole }) {
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')
  const details = dashboardDetails[expectedRole]

  useEffect(() => {
    let active = true
    authService.getSession()
      .then((result) => {
        if (!active) return
        const sessionUser = result.user || result
        const actualRole = String(sessionUser.role || '').toUpperCase()
        if (!roleRoutes[actualRole]) throw new Error('Your account role could not be verified.')
        if (actualRole !== expectedRole) {
          window.location.replace(roleRoutes[actualRole])
          return
        }
        setUser(sessionUser)
      })
      .catch((sessionError) => {
        if (active) setError(sessionError.message || 'Your session could not be verified. Please sign in again.')
      })
    return () => { active = false }
  }, [expectedRole])

  async function logout() {
    try { await authService.logout() } finally { window.location.assign('/') }
  }

  if (expectedRole === 'CUSTOMER' && user) {
    return <CustomerDashboard user={user} onLogout={logout} />
  }
  if (expectedRole === 'MANAGER' && user) {
    return <ManagerDashboard />
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header"><a className="auth-brand dashboard-brand" href="/"><span className="auth-monogram">G</span><span>GRANDVISTA<small>HOSPITALITY</small></span></a><button type="button" onClick={logout}>Sign out</button></header>
      <section className="dashboard-content"><p className="auth-eyebrow">{expectedRole} DASHBOARD</p><h1>{user ? `Welcome, ${user.fullName || user.name || user.email}.` : details.title}</h1><p>{details.description}</p>{error ? <div className="auth-error" role="alert">{error} <a href="/login">Return to login</a></div> : !user ? <p className="dashboard-loading">Verifying your secure session…</p> : <div className="dashboard-welcome"><span className="auth-monogram">{(user.fullName || user.name || 'G').charAt(0).toUpperCase()}</span><div><strong>{user.fullName || user.name || user.email}</strong><small>Signed in as {expectedRole.toLowerCase()}</small></div></div>}<a className="dashboard-home-link" href="/">Return to GrandVista <span>↗</span></a></section>
    </main>
  )
}

export default function AuthApp() {
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  const dashboardMatch = path.match(/^\/dashboard\/(customer|manager|admin)$/)
  const paymentMatch = path.match(/^\/payment\/([^/]+)$/)
  if (path === '/manager/login') {
    window.location.replace('/login')
    return null
  }
  if (path === '/manager/dashboard') {
    window.location.replace('/dashboard/manager')
    return null
  }
  if (dashboardMatch) return <RoleDashboard expectedRole={dashboardMatch[1].toUpperCase()} />
  if (paymentMatch) return <PaymentPage bookingId={decodeURIComponent(paymentMatch[1])} />
  if (path === '/rooms') return <RoomsPage />
  if (path === '/destinations') return <DestinationsPage />
  if (path === '/food') return <FoodPage />
  if (path === '/register') return <AuthPage mode="register" />
  if (path === '/login') return <AuthPage mode="login" />
  return <Homepage />
}