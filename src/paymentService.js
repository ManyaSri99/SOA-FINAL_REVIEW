async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`/api/payments${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })
  } catch {
    throw new Error('Unable to connect to Payment Service. Please try again.')
  }

  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(result.message || 'We could not complete this payment.')
    error.status = response.status
    throw error
  }
  return result
}

export const paymentService = {
  createCheckout(roomId, stay) {
    return request('/checkouts', {
      method: 'POST',
      body: JSON.stringify({ roomId, ...stay }),
    })
  },

  checkout(bookingId) {
    return request(`/checkouts/${encodeURIComponent(bookingId)}`)
  },

  attempt(bookingId, paymentMethod, simulationResult) {
    return request(`/checkouts/${encodeURIComponent(bookingId)}/attempts`, {
      method: 'POST',
      body: JSON.stringify({ paymentMethod, simulationResult }),
    })
  },

  bookings() {
    return request('/bookings')
  },

  history() {
    return request('/history')
  },

  cancelBooking(bookingId) {
    return request(`/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: 'POST' })
  },
}