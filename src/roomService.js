const roomServiceUrl = (import.meta.env.VITE_ROOM_SERVICE_URL || '/api/rooms').replace(/\/$/, '')

async function request(url, options = {}) {
  let response
  try {
    response = await fetch(url, { ...options, credentials: 'include' })
  } catch {
    throw new Error('Unable to connect to Room Service. Please try again.')
  }

  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(result.message || 'We could not complete your request.')
    error.status = response.status
    throw error
  }
  return result
}

export const roomService = {
  list(filters) {
    const params = new URLSearchParams(filters)
    return request(`${roomServiceUrl}?${params}`)
  },

  book(roomId, stay) {
    return request(`${roomServiceUrl}/${encodeURIComponent(roomId)}/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stay),
    })
  },
}