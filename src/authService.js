const authBaseUrl = (import.meta.env.VITE_AUTH_SERVICE_URL || '/api/auth').replace(/\/$/, '')

async function request(path, options = {}) {
  let response

  try {
    response = await fetch(`${authBaseUrl}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })
  } catch {
    throw new Error('Unable to connect to the authentication service. Please try again.')
  }

  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = result.message || (response.status === 401
      ? 'Email or password is incorrect.'
      : response.status === 409
        ? 'An account with this email already exists.'
        : 'We could not complete your request. Please try again.')
    throw new Error(message)
  }

  return result
}

export const authService = {
  register: (details) => request('/register', {
    method: 'POST',
    body: JSON.stringify(details),
  }),

  login: (credentials) => request('/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  }),

  getSession: () => request('/me', { method: 'GET' }),

  logout: () => request('/logout', { method: 'POST' }),
}