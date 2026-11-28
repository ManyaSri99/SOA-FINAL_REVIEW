import { useEffect, useState } from 'react'
import { roomService } from './roomService.js'
import { paymentService } from './paymentService.js'
import { requireArray } from './apiResponse.js'
import './RoomsPage.css'

const defaultRoomTypes = ['Single Room', 'Double Room', 'Deluxe Room', 'Family Room', 'Luxury Suite']

function dateAfter(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

const initialFilters = {
  checkIn: dateAfter(1),
  checkOut: dateAfter(3),
  type: '',
  location: '',
  minPrice: '',
  maxPrice: '',
}

function RoomsPage() {
  const [filters, setFilters] = useState(initialFilters)
  const [rooms, setRooms] = useState([])
  const [locations, setLocations] = useState([])
  const [roomTypes, setRoomTypes] = useState(defaultRoomTypes)
  const [summary, setSummary] = useState({ totalRooms: 0, availableRooms: 0, bookedRooms: 0, occupiedRooms: 0 })
  const [loading, setLoading] = useState(true)
  const [bookingRoom, setBookingRoom] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)

  async function loadRooms(searchFilters = filters) {
    setLoading(true)
    setError('')
    try {
      const response = await roomService.list(searchFilters)
      const roomList = requireArray(response.rooms, 'Room Service rooms')
        .map((room) => ({ ...room, facilities: requireArray(room.facilities, 'Room Service facilities') }))
      setRooms(roomList)
      setLocations(requireArray(response.locations, 'Room Service locations'))
      setSummary(response.summary)
      setRoomTypes(requireArray(response.categories, 'Room Service categories'))
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    roomService.list(initialFilters)
      .then((response) => {
        if (!active) return
        const roomList = requireArray(response.rooms, 'Room Service rooms')
          .map((room) => ({ ...room, facilities: requireArray(room.facilities, 'Room Service facilities') }))
        setRooms(roomList)
        setLocations(requireArray(response.locations, 'Room Service locations'))
        setSummary(response.summary)
        setRoomTypes(requireArray(response.categories, 'Room Service categories'))
      })
      .catch((loadError) => {
        if (active) setError(loadError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  function updateFilter(event) {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  function submitFilters(event) {
    event.preventDefault()
    if (filters.checkOut <= filters.checkIn) {
      setError('Check-out must be after check-in.')
      return
    }
    loadRooms(filters)
  }

  async function bookRoom(room) {
    setBookingRoom(room.id)
    setNotice(null)
    try {
      const result = await paymentService.createCheckout(room.id, {
        checkIn: filters.checkIn,
        checkOut: filters.checkOut,
      })
      window.location.assign(`/payment/${encodeURIComponent(result.checkout.bookingId)}`)
    } catch (bookingError) {
      if (bookingError.status === 401) {
        setNotice({ type: 'error', text: 'Sign in to book a room.' })
      } else {
        setNotice({ type: 'error', text: bookingError.message })
      }
    } finally {
      setBookingRoom('')
    }
  }

  return (
    <div className="grandvista rooms-page">
      <header className="gv-header">
        <a className="gv-brand" href="/" aria-label="GrandVista home"><span className="gv-monogram">G</span><span>GRANDVISTA<small>HOSPITALITY</small></span></a>
        <nav className="gv-nav" aria-label="Main navigation"><a href="/">Home</a><a className="current" href="/rooms">Hotels</a><a href="/destinations">Destinations</a><a href="/food">Food</a><a href="/dashboard/customer">My Bookings</a></nav>
        <div className="gv-account"><a href="/login">Login</a><a className="gv-register" href="/register">Register</a></div>
      </header>

      <main>
        <section className="rooms-heading"><div><p className="gv-eyebrow">A stay to make your own</p><h1>Rooms &amp; availability</h1><p>Thoughtful rooms, considered details, and a place that feels like yours.</p></div><span className="rooms-heading-note">GRANDVISTA COLLECTION <i>✦</i></span></section>

        <section className="rooms-summary" aria-label="Room inventory summary">
          <div><span>Total rooms</span><strong>{summary.totalRooms}</strong></div>
          <div><span>Available</span><strong>{summary.availableRooms}</strong></div>
          <div><span>Booked</span><strong>{summary.bookedRooms}</strong></div>
          <div><span>Occupied</span><strong>{summary.occupiedRooms}</strong></div>
        </section>

        <section className="rooms-content">
          <form className="room-filters" onSubmit={submitFilters}>
            <label><span>ROOM TYPE</span><select name="type" value={filters.type} onChange={updateFilter}><option value="">All room types</option>{roomTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
            <label><span>HOTEL LOCATION</span><select name="location" value={filters.location} onChange={updateFilter}><option value="">All locations</option>{locations.map((location) => <option key={location}>{location}</option>)}</select></label>
            <label><span>CHECK IN</span><input name="checkIn" type="date" min={dateAfter(0)} value={filters.checkIn} onChange={updateFilter} required /></label>
            <label><span>CHECK OUT</span><input name="checkOut" type="date" min={filters.checkIn} value={filters.checkOut} onChange={updateFilter} required /></label>
            <div className="price-filter"><span>PRICE / NIGHT</span><div><label className="visually-hidden" htmlFor="min-price">Minimum price</label><input id="min-price" name="minPrice" type="number" min="0" placeholder="Min $" value={filters.minPrice} onChange={updateFilter} /><span>to</span><label className="visually-hidden" htmlFor="max-price">Maximum price</label><input id="max-price" name="maxPrice" type="number" min="0" placeholder="Max $" value={filters.maxPrice} onChange={updateFilter} /></div></div>
            <button type="submit" disabled={loading}>{loading ? 'Checking…' : 'Check availability'} <span aria-hidden="true">→</span></button>
          </form>

          {error && <div className="rooms-alert" role="alert">{error}</div>}
          {notice && <div className={`rooms-notice ${notice.type}`} role="status">{notice.text}{notice.type === 'error' && notice.text.startsWith('Sign in') && <> <a href="/login">Login</a></>}</div>}

          <div className="rooms-results-heading"><div><h2>Find your room</h2><p>{loading ? 'Checking selected dates…' : `${rooms.length} room${rooms.length === 1 ? '' : 's'} match your search`}</p></div><span>{filters.checkIn} <i>→</i> {filters.checkOut}</span></div>

          {loading && <div className="rooms-loading" role="status">Finding rooms for your stay…</div>}
          {!loading && !error && rooms.length === 0 && <div className="rooms-empty"><h3>No rooms match those filters.</h3><p>Try different dates, a wider price range, or another location.</p></div>}
          {!loading && rooms.length > 0 && <div className="room-grid">{rooms.map((room) => <article className="room-card" key={room.id}>
            <div className="room-image"><img src={room.imageUrl} alt={`${room.roomType} at ${room.hotelName}`} loading="lazy" /><span className={`room-status ${room.availabilityStatus.toLowerCase()}`}><i />{room.availabilityStatus === 'AVAILABLE' ? 'Available' : room.availabilityStatus === 'OCCUPIED' ? 'Occupied' : 'Booked'}</span><span className="room-number">ROOM {room.roomNumber}</span></div>
            <div className="room-card-body"><div className="room-title"><div><p>{room.hotelName} · {room.location}</p><h3>{room.roomType}</h3></div><span><strong>${room.pricePerNight}</strong><small> / night</small></span></div>
              <ul className="room-facilities">{room.facilities.map((facility) => <li key={facility}>{facility}</li>)}</ul>
              <div className="room-card-footer"><span className={room.available ? 'date-status available' : 'date-status unavailable'}>{room.available ? 'Available for your dates' : 'Unavailable for your dates'}</span><button type="button" disabled={!room.available || bookingRoom === room.id} onClick={() => bookRoom(room)}>{bookingRoom === room.id ? 'Booking…' : 'Book Now'} <span aria-hidden="true">→</span></button></div>
            </div>
          </article>)}</div>}
        </section>
      </main>

      <footer className="gv-footer"><div className="gv-footer-bottom gv-section"><span>© 2026 GrandVista Hospitality</span><a href="/">Return home</a><span>Thoughtfully hosted, everywhere.</span></div></footer>
    </div>
  )
}

export default RoomsPage