import { useEffect, useState } from 'react'
import { destinationService } from './destinationService.js'
import { requireArray } from './apiResponse.js'
import './DestinationsPage.css'

const formatPrice = (price) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
}).format(price)

function DestinationsPage() {
  const [destinations, setDestinations] = useState([])
  const [selected, setSelected] = useState(null)
  const [hotels, setHotels] = useState([])
  const [loading, setLoading] = useState(true)
  const [hotelsLoading, setHotelsLoading] = useState(false)
  const [error, setError] = useState('')
  const [hotelsError, setHotelsError] = useState('')

  useEffect(() => {
    let active = true
    destinationService.list()
      .then((result) => {
        const destinationList = requireArray(result.destinations, 'Destination Service destinations')
          .map((destination) => ({
            ...destination,
            attractions: requireArray(destination.attractions, 'Destination Service attractions'),
          }))
        if (active) setDestinations(destinationList)
      })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function exploreHotels(destination) {
    setSelected(destination)
    setHotels([])
    setHotelsError('')
    setHotelsLoading(true)
    try {
      const result = await destinationService.hotels(destination.slug)
      setHotels(requireArray(result.hotels, 'Destination Service hotels'))
    } catch (loadError) {
      setHotelsError(loadError.message)
    } finally {
      setHotelsLoading(false)
    }
  }

  return (
    <div className="grandvista destinations-page">
      <header className="gv-header">
        <a className="gv-brand" href="/" aria-label="GrandVista home"><span className="gv-monogram">G</span><span>GRANDVISTA<small>HOSPITALITY</small></span></a>
        <nav className="gv-nav" aria-label="Main navigation"><a href="/">Home</a><a href="/rooms">Hotels</a><a className="current" href="/destinations">Destinations</a><a href="/food">Food</a><a href="/dashboard/customer">My Bookings</a></nav>
        <div className="gv-account"><a href="/login">Login</a><a className="gv-register" href="/register">Register</a></div>
      </header>

      <main>
        <section className="destination-masthead">
          <div><p className="gv-eyebrow">A little further afield</p><h1>Find your<br /><em>somewhere.</em></h1></div>
          <p>From slow coastal mornings to old-city evenings, discover a GrandVista stay shaped by the spirit of its place.</p>
          <span className="destination-edition">THE GRANDVISTA INDIA COLLECTION <i>✦</i></span>
        </section>

        <section className="destination-content gv-section" aria-labelledby="destination-list-title">
          <div className="destination-section-heading"><div><p className="gv-eyebrow">Eight ways to see India</p><h2 id="destination-list-title">Made for the mood you’re in.</h2></div><p>Choose a place to find its neighbourhood stays.</p></div>
          {error && <div className="destination-error" role="alert">{error}</div>}
          {loading && <div className="destination-loading" role="status">Finding your destinations…</div>}
          {!loading && !error && <div className="destination-cards">{destinations.map((destination, index) => <article className={`destination-card ${selected?.slug === destination.slug ? 'selected' : ''}`} key={destination.slug}>
            <div className="destination-card-image"><img src={destination.imageUrl} alt={`${destination.name}, ${destination.region}`} loading={index < 3 ? 'eager' : 'lazy'} /><span>{String(index + 1).padStart(2, '0')} / 08</span></div>
            <div className="destination-card-copy"><p className="destination-region">{destination.region}</p><h3>{destination.name}</h3><p className="destination-description">{destination.description}</p>
              <div className="destination-attractions"><strong>DON’T MISS</strong><ul>{destination.attractions.map((attraction) => <li key={attraction}>{attraction}</li>)}</ul></div>
              <div className="destination-card-meta"><span>{destination.availableHotels} GrandVista hotels</span><span>Rooms from <strong>{formatPrice(destination.startingPrice)}</strong></span></div>
              <button type="button" className="destination-explore" aria-expanded={selected?.slug === destination.slug} onClick={() => exploreHotels(destination)}>{selected?.slug === destination.slug ? 'Refresh Hotels' : 'Explore Hotels'} <span aria-hidden="true">→</span></button>
            </div>
          </article>)}</div>}
        </section>

        {selected && <section className="destination-hotels gv-section" aria-live="polite">
          <div className="destination-hotels-heading"><div><p className="gv-eyebrow">Your stay in {selected.name}</p><h2>GrandVista hotels</h2></div><button type="button" onClick={() => { setSelected(null); setHotels([]) }} aria-label="Close hotel results">×</button></div>
          {hotelsLoading && <div className="destination-loading" role="status">Finding available hotels in {selected.name}…</div>}
          {hotelsError && <div className="destination-error" role="alert">{hotelsError}</div>}
          {!hotelsLoading && !hotelsError && hotels.length === 0 && <p className="destination-empty">No hotels are currently available here.</p>}
          {!hotelsLoading && hotels.length > 0 && <div className="destination-hotel-grid">{hotels.map((hotel) => <article className="destination-hotel-card" key={hotel.id}><div className="destination-hotel-image"><img src={hotel.imageUrl} alt={hotel.name} loading="lazy" /><span><i />Available</span></div><div className="destination-hotel-copy"><p>{selected.name} · {hotel.area}</p><h3>{hotel.name}</h3><span>{hotel.description}</span><div><span>Starting room price</span><strong>{formatPrice(hotel.startingPrice)}<small> / night</small></strong></div></div></article>)}</div>}
        </section>}
      </main>

      <footer className="gv-footer"><div className="gv-footer-bottom gv-section"><span>© 2026 GrandVista Hospitality</span><a href="/">Return home</a><span>Thoughtfully hosted, everywhere.</span></div></footer>
    </div>
  )
}

export default DestinationsPage