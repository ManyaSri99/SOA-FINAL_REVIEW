import { useState } from 'react'
import { requireArray } from './apiResponse.js'
import './Homepage.css'

const photo = (id, width = 900) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`

const destinations = [
  ['Maldives', 'Overwater escapes', 'photo-1514282401047-d79a71a590e8'],
  ['Kyoto, Japan', 'Quietly unforgettable', 'photo-1493976040374-85c8e12f0c0e'],
  ['Santorini, Greece', 'Island days, slow nights', 'photo-1533105079780-92b9be482077'],
  ['Paris, France', 'A little more romance', 'photo-1502602898657-3e91760cbb34'],
]

const hotels = [
  ['The Grand Azure', 'Ubud, Bali', '4.98', '$284', '6', 'photo-1571896349842-33c89424de2d', 'GUEST FAVOURITE'],
  ['Maison des Lumières', 'Paris, France', '4.92', '$365', '3', 'photo-1564501049412-61c2a3083791', 'CITY SANCTUARY'],
  ['Cliffside House', 'Amalfi Coast, Italy', '4.96', '$428', '2', 'photo-1542314831-068cd1dbfeeb', 'SEA VIEW'],
]

const dishes = [
  ['Garden at golden hour', 'Heirloom tomato · basil · burrata', '₹320'],
  ['Wood-fired sea bass', 'Lemon leaf · fennel · olive oil', '₹890'],
  ['The Grand dessert', 'Valrhona chocolate · salted caramel', '₹340'],
]

function Homepage() {
  const [status, setStatus] = useState('')
  const [results, setResults] = useState(null)
  const [searching, setSearching] = useState(false)

  async function searchHotels(event) {
    event.preventDefault()
    const criteria = Object.fromEntries(new FormData(event.currentTarget).entries())
    setSearching(true)
    setResults(null)
    setStatus('Searching stays for you…')

    try {
      const response = await fetch(import.meta.env.VITE_HOTEL_SEARCH_URL || '/api/hotels/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(criteria),
      })
      if (!response.ok) throw new Error(`Hotel search returned ${response.status}.`)
      const payload = await response.json()
      const hotelResults = Array.isArray(payload)
        ? payload
        : payload && typeof payload === 'object'
          ? payload.hotels ?? payload.results
          : undefined
      const hotelsFound = requireArray(hotelResults, 'Hotel Search')
      setResults(hotelsFound)
      setStatus(hotelsFound.length
        ? `${hotelsFound.length} stays match your dates and destination.`
        : 'No stays found for those dates. Try another destination.')
    } catch (error) {
      setStatus(`${error.message} Check the booking service and VITE_HOTEL_SEARCH_URL configuration.`)
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="grandvista">
      <header className="gv-header" id="home">
        <a className="gv-brand" href="#home" aria-label="GrandVista home"><span className="gv-monogram">G</span><span>GRANDVISTA<small>HOSPITALITY</small></span></a>
        <nav className="gv-nav" aria-label="Main navigation">
          <a className="current" href="#home">Home</a><a href="/rooms">Hotels</a><a href="/destinations">Destinations</a><a href="/food">Food</a><a href="/dashboard/customer">My Bookings</a>
        </nav>
        <div className="gv-account"><a href="/login">Login</a><a className="gv-register" href="/register">Register</a></div>
      </header>

      <main>
        <section className="gv-hero" aria-labelledby="gv-title">
          <img className="gv-hero-image" src={photo('photo-1764072332451-2ec2c0a7a2e5', 2200)} alt="An ornate ballroom with chandeliers and arched doorways" />
          <div className="gv-hero-overlay" />
          <div className="gv-hero-copy"><p className="gv-eyebrow gv-light">A finer way to get away</p><h1 id="gv-title">Grand Stay,<br />Stay World</h1><p className="gv-subtitle">Considered stays, in places that stay with you.</p><a className="gv-text-link gv-white-link" href="#hotels">Explore our collection <span>↗</span></a></div>
          <div className="gv-caption"><span>01 / 04</span><span>THE GRAND AZURE · UBUD, BALI</span></div>
        </section>

        <section className="gv-booking" id="bookings" aria-label="Find a hotel">
          <form onSubmit={searchHotels}>
            <label className="gv-field gv-location-field"><span>DESTINATION</span><input name="destination" placeholder="Where would you like to go?" required /></label>
            <label className="gv-field"><span>CHECK IN</span><input name="checkIn" type="date" required /></label>
            <label className="gv-field"><span>CHECK OUT</span><input name="checkOut" type="date" required /></label>
            <label className="gv-field"><span>GUESTS</span><select name="guests" defaultValue="2"><option value="1">1 guest</option><option value="2">2 guests</option><option value="3">3 guests</option><option value="4">4 guests</option><option value="5">5+ guests</option></select></label>
            <label className="gv-field"><span>ROOMS</span><select name="rooms" defaultValue="1"><option value="1">1 room</option><option value="2">2 rooms</option><option value="3">3 rooms</option><option value="4">4 rooms</option></select></label>
            <button className="gv-search" disabled={searching} type="submit">{searching ? 'Searching…' : 'Search Hotels'} <span>→</span></button>
          </form>
          {status && <div className="gv-search-status" role="status" aria-live="polite">{status}{results?.length > 0 && <div>{results.slice(0, 3).map((hotel, index) => <span key={hotel.id || hotel.name || index}>{hotel.name || hotel.hotelName || 'Hotel'}{hotel.price ? ` · ${hotel.price}` : ''}</span>)}</div>}</div>}
        </section>

        <section className="gv-section gv-destinations" id="destinations">
          <div className="gv-section-heading"><div><p className="gv-eyebrow">A world of possibility</p><h2>Somewhere wonderful<br />is waiting.</h2></div><a className="gv-text-link" href="/destinations">View all destinations <span>↗</span></a></div>
          <div className="gv-destination-grid">{destinations.map(([name, note, image], index) => <a className={`gv-destination gv-destination-${index + 1}`} href="/destinations" key={name}><img src={photo(image)} alt={name} loading="lazy" /><span><small>{note}</small><strong>{name}</strong></span><i>↗</i></a>)}</div>
        </section>

        <section className="gv-featured" id="hotels"><div className="gv-section">
          <div className="gv-section-heading"><div><p className="gv-eyebrow">Stay somewhere exceptional</p><h2>Places with a point of view.</h2></div><a className="gv-text-link" href="/rooms">See every hotel <span>↗</span></a></div>
          <div className="gv-hotel-grid">{hotels.map(([name, location, rating, price, rooms, image, tag]) => <article className="gv-hotel" key={name}><a className="gv-hotel-image" href="/rooms"><img src={photo(image, 1000)} alt={`${name}, ${location}`} loading="lazy" /><span className="gv-tag">{tag}</span><span className="gv-heart" aria-label="Save hotel">♡</span></a><div className="gv-hotel-info"><div className="gv-hotel-title"><h3>{name}</h3><span>★ {rating}</span></div><p>{location}</p><div className="gv-hotel-meta"><span>{rooms} rooms available</span><span><b>{price}</b> / night</span></div></div></article>)}</div>
        </div></section>

        <section className="gv-dining gv-section" id="food">
          <div className="gv-dining-image"><img src={photo('photo-1414235077428-338989a2e8c0', 1200)} alt="An intimate candlelit dining room set for dinner" loading="lazy" /><span>SLOW EVENINGS, BEAUTIFULLY SERVED</span></div>
          <div className="gv-dining-copy"><p className="gv-eyebrow">At the table</p><h2>Good food.<br />Good company.<br /><em>No particular plans.</em></h2><p className="gv-dining-intro">From a long, lazy breakfast to supper worth staying in for, our kitchens make every moment taste like it belongs.</p>
            <div className="gv-menu">{dishes.map(([name, detail, price]) => <div className="gv-dish" key={name}><span><strong>{name}</strong><small>{detail}</small></span><b>{price}</b></div>)}</div>
            <div className="gv-order-footer"><span>Room service, whenever you like</span><a href="/food" className="gv-text-link">Explore the menu <span>↗</span></a></div>
          </div>
        </section>

        <section className="gv-review"><div className="gv-section"><p className="gv-eyebrow gv-light">The feeling is mutual</p><div className="gv-stars" aria-label="Five out of five stars">★★★★★</div><blockquote>“The kind of place that makes you forget to check your phone. We’re already planning our return.”</blockquote><div className="gv-reviewer"><span>AM</span><p><strong>Amelia M.</strong><small>Stayed at The Grand Azure · October 2025</small></p></div><div className="gv-review-index"><span>01 ─ 03</span><span>GUEST NOTES</span></div></div></section>

        <section className="gv-newsletter gv-section"><div><p className="gv-eyebrow">A little inspiration, occasionally</p><h2>Find your next elsewhere.</h2></div><form onSubmit={(event) => event.preventDefault()}><label className="gv-visually-hidden" htmlFor="gv-email">Email address</label><input id="gv-email" type="email" placeholder="Your email address" /><button type="submit">Join us <span>→</span></button></form></section>
      </main>

      <footer className="gv-footer"><div className="gv-footer-main gv-section"><div className="gv-footer-brand"><a className="gv-brand" href="#home"><span className="gv-monogram">G</span><span>GRANDVISTA<small>HOSPITALITY</small></span></a><p>Stay somewhere that<br />feels like somewhere.</p></div><div><strong>EXPLORE</strong><a href="#hotels">Our hotels</a><a href="/destinations">Destinations</a><a href="/food">Dining</a></div><div><strong>YOUR STAY</strong><a href="#bookings">Find a room</a><a href="#bookings">My bookings</a><a href="/login">Login</a><a href="/register">Register</a></div><div><strong>WE’RE HERE FOR YOU</strong><a href="mailto:stay@grandvista.com">stay@grandvista.com</a><small>Available every day, wherever you are.</small></div></div><div className="gv-footer-bottom gv-section"><span>© 2026 GrandVista Hospitality</span><span>Thoughtfully hosted, everywhere.</span><div><a href="#home">Privacy</a><a href="#home">Instagram ↗</a></div></div></footer>
    </div>
  )
}

export default Homepage