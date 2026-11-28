export function requireArray(value, source) {
  if (!Array.isArray(value)) {
    throw new Error(`${source} returned an invalid list. Please refresh and try again.`)
  }
  return value
}
