const foodServiceUrl = '/api/food'

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${foodServiceUrl}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })
  } catch {
    throw new Error('Unable to connect to Food Ordering Service. Please try again.')
  }

  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(result.message || 'We could not complete your request.')
    error.status = response.status
    error.data = result
    throw error
  }
  return result
}

export const foodService = {
  async menu() {
    try {
      return await request('/menu')
    } catch (error) {
      if (error.status === 503 && error.data.items) return error.data
      throw error
    }
  },

  rooms() {
    return request('/rooms')
  },

  orders() {
    return request('/orders')
  },

  placeOrder(order) {
    return request('/orders', { method: 'POST', body: JSON.stringify(order) })
  },

  updateStatus(orderId, status) {
    return request(`/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
  },
}