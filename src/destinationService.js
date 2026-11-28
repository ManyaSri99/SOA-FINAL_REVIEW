const destinationsUrl = (import.meta.env.VITE_DESTINATION_SERVICE_URL || '/api/destinations').replace(/\/$/, '')

async function request(url) {
  let response
  try {
    response = await fetch(url, { credentials: 'include' })
  } catch {
    throw new Error('Unable to connect to Destination Service. Please try again.')
  }

  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message || 'We could not load this destination information.')
  return result
}

export const destinationService = {
  list() {
    return request(destinationsUrl)
  },

  hotels(slug) {
    return request(`${destinationsUrl}/${encodeURIComponent(slug)}/hotels`)
  },
}