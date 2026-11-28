async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`/api/manager${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })
  } catch {
    throw new Error('Unable to connect to the Manager Service. Please try again.')
  }

  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(result.message || 'The Manager Service could not complete your request.')
    error.status = response.status
    throw error
  }
  return result
}

export const managerService = {
  stats: () => request('/stats'),
  rooms: () => request('/rooms'),
  createRoom: (room) => request('/rooms', { method: 'POST', body: JSON.stringify(room) }),
  updateRoom: (roomId, room) => request(`/rooms/${encodeURIComponent(roomId)}`, { method: 'PATCH', body: JSON.stringify(room) }),
  setRoomAvailability: (roomId, isAvailable) => request(`/rooms/${encodeURIComponent(roomId)}/availability`, { method: 'PATCH', body: JSON.stringify({ isAvailable }) }),
  deleteRoom: (roomId) => request(`/rooms/${encodeURIComponent(roomId)}`, { method: 'DELETE' }),
  updatePricing: (roomId, pricing) => request(`/rooms/${encodeURIComponent(roomId)}/pricing`, { method: 'PATCH', body: JSON.stringify(pricing) }),
  categories: () => request('/categories'),
  addCategory: (name) => request('/categories', { method: 'POST', body: JSON.stringify({ name }) }),
  deleteCategory: (name) => request(`/categories/${encodeURIComponent(name)}`, { method: 'DELETE' }),
  customers: () => request('/customers'),
  customerBookings: (customerId) => request(`/customers/${encodeURIComponent(customerId)}/bookings`),
  bookings: (search = '', filters = {}) => {
    const params = new URLSearchParams({ search, ...filters })
    return request(`/bookings?${params}`)
  },
  customers: () => request('/customers'),
  customerBookings: (customerId) => request(`/customers/${encodeURIComponent(customerId)}/bookings`),
  bookingAction: (bookingId, action) => request(`/bookings/${encodeURIComponent(bookingId)}`, { method: 'PATCH', body: JSON.stringify({ action }) }),
  transactions: (status = '') => request(`/transactions${status ? `?status=${encodeURIComponent(status)}` : ''}`),
}

export const managerFoodService = {
  async request(path, options = {}) {
    let response
    try {
      response = await fetch(`/api/food/manage${path}`, {
        ...options,
        credentials: 'include',
        headers: {
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers,
        },
      })
    } catch {
      throw new Error('Unable to connect to Food Service. Please try again.')
    }
    const result = await response.json().catch(() => ({}))
    if (!response.ok) {
      const error = new Error(result.message || 'Food Service could not complete your request.')
      error.status = response.status
      throw error
    }
    return result
  },

  menu() { return this.request('/menu') },
  orders() { return this.request('/orders') },
  analytics() { return this.request('/analytics') },
  createItem(item) { return this.request('/menu', { method: 'POST', body: JSON.stringify(item) }) },
  updateItem(id, item) { return this.request(`/menu/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(item) }) },
  deleteItem(id) { return this.request(`/menu/${encodeURIComponent(id)}`, { method: 'DELETE' }) },
  updateOrder(orderId, status) {
    return fetch(`/api/food/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }).then(async (response) => {
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.message || 'Food order status could not be updated.')
      return result
    })
  },
}