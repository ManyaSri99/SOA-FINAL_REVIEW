import { useEffect, useState } from 'react'
import { destinationService } from './destinationService.js'
import { foodService } from './foodService.js'
import { paymentService } from './paymentService.js'
import { roomService } from './roomService.js'
import { requireArray } from './apiResponse.js'
import './CustomerDashboard.css'

const foodCategories = ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts', 'Beverages']
const currency = (amount) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0)
const dateLabel = (value) => new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

function localDateOffset(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function CustomerDashboard({ user, onLogout }) {
  const [bookings, setBookings] = useState([])
  const [payments, setPayments] = useState([])
  const [destinations, setDestinations] = useState([])
  const [roomSummary, setRoomSummary] = useState({ totalRooms: 0, availableRooms: 0, bookedRooms: 0, occupiedRooms: 0 })
  const [menu, setMenu] = useState([])
  const [foodRooms, setFoodRooms] = useState([])
  const [foodOrders, setFoodOrders] = useState([])
  const [foodReady, setFoodReady] = useState(false)
  const [foodMessage, setFoodMessage] = useState('')
  const [sectionErrors, setSectionErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [reservationView, setReservationView] = useState('upcoming')
  const [foodCategory, setFoodCategory] = useState('Breakfast')
  const [foodCart, setFoodCart] = useState({})
  const [deliveryRoom, setDeliveryRoom] = useState('')
  const [placingFoodOrder, setPlacingFoodOrder] = useState(false)

  useEffect(() => {
    let active = true
    const start = localDateOffset(1)
    const end = localDateOffset(2)
    const tasks = [
      paymentService.bookings().then((result) => { if (active) setBookings(requireArray(result.bookings, 'Payment Service bookings')) }).catch((error) => { if (active) setSectionErrors((current) => ({ ...current, reservations: error.message })) }),
      paymentService.history().then((result) => { if (active) setPayments(requireArray(result.payments, 'Payment Service payments')) }).catch((error) => { if (active) setSectionErrors((current) => ({ ...current, payments: error.message })) }),
      roomService.list({ checkIn: start, checkOut: end }).then((result) => { if (active) setRoomSummary(result.summary) }).catch((error) => { if (active) setSectionErrors((current) => ({ ...current, rooms: error.message })) }),
      destinationService.list().then((result) => {
        const destinationList = requireArray(result.destinations, 'Destination Service destinations')
          .map((destination) => ({
            ...destination,
            attractions: requireArray(destination.attractions, 'Destination Service attractions'),
          }))
        if (active) setDestinations(destinationList)
      }).catch((error) => { if (active) setSectionErrors((current) => ({ ...current, destinations: error.message })) }),
      foodService.menu().then((result) => {
        if (!active) return
        setMenu(requireArray(result.items, 'Food Service menu'))
        setFoodReady(Boolean(result.serviceReady))
        if (!result.serviceReady) setFoodMessage(result.message || 'Food ordering is temporarily unavailable.')
      }).catch((error) => { if (active) setSectionErrors((current) => ({ ...current, food: error.message })) }),
      foodService.rooms().then((result) => { if (active) setFoodRooms(requireArray(result.rooms, 'Food Service rooms')) }).catch((error) => {
        if (active) setSectionErrors((current) => ({ ...current, food: current.food || error.message }))
      }),
      foodService.orders().then((result) => {
        const orderList = requireArray(result.orders, 'Food Service orders')
          .map((order) => ({ ...order, items: requireArray(order.items, 'Food Service order items') }))
        if (active) setFoodOrders(orderList)
      }).catch((error) => {
        if (active && error.status !== 503) setSectionErrors((current) => ({ ...current, foodOrders: error.message }))
      }),
    ]
    Promise.allSettled(tasks).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const upcomingBookings = bookings.filter((booking) => booking.booking_status !== 'CANCELLED' && booking.check_in >= localDateOffset(0))
  const previousBookings = bookings.filter((booking) => booking.booking_status === 'CANCELLED' || booking.check_in < localDateOffset(0))
  const cartItems = Object.values(foodCart)
  const foodTotal = cartItems.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0)

  function addFood(item) {
    setFoodCart((current) => ({ ...current, [item.id]: { item, quantity: (current[item.id]?.quantity || 0) + 1 } }))
  }

  function adjustFood(itemId, amount) {
    setFoodCart((current) => {
      const next = { ...current }
      const quantity = (next[itemId]?.quantity || 0) + amount
      if (quantity <= 0) delete next[itemId]
      else next[itemId] = { ...next[itemId], quantity }
      return next
    })
  }

  async function placeFoodOrder() {
    if (!foodReady || !deliveryRoom || cartItems.length === 0) return
    setPlacingFoodOrder(true)
    setSectionErrors((current) => ({ ...current, food: '' }))
    try {
      const result = await foodService.placeOrder({
        roomNumber: deliveryRoom,
        items: cartItems.map(({ item, quantity }) => ({ foodId: item.id, quantity })),
      })
      const order = {
        ...result.order,
        items: requireArray(result.order?.items, 'Food Service order items'),
      }
      setFoodOrders((current) => [order, ...current])
      setFoodCart({})
      setNotice(`Food order placed for room ${deliveryRoom}.`)
    } catch (error) {
      setSectionErrors((current) => ({ ...current, food: error.message }))
    } finally {
      setPlacingFoodOrder(false)
    }
  }

  async function cancelBooking(booking) {
    if (!window.confirm(`Cancel reservation ${booking.booking_id}?`)) return
    setNotice('')
    try {
      await paymentService.cancelBooking(booking.booking_id)
      setBookings((current) => current.map((item) => item.booking_id === booking.booking_id
        ? { ...item, booking_status: 'CANCELLED', approval_status: 'CANCELLED' }
        : item))
      setNotice(`Reservation ${booking.booking_id} was cancelled.`)
    } catch (error) {
      setSectionErrors((current) => ({ ...current, reservations: error.message }))
    }
  }

  const name = user.fullName || user.name || user.email
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('')
  const today = localDateOffset(0)
  const bookingCard = (booking) => <article className="customer-booking-card" key={booking.booking_id}>
    <div className="customer-booking-main"><div className="customer-booking-icon">G</div><div><span>{booking.hotel_name} · ROOM {booking.room_number}</span><strong>{booking.room_type}</strong><small>{dateLabel(booking.check_in)} – {dateLabel(booking.check_out)}</small></div></div>
    <div className="customer-booking-meta"><span className={`customer-status ${(booking.booking_status || '').toLowerCase()}`}>{booking.booking_status}{booking.approval_status === 'PENDING' ? ' · PENDING APPROVAL' : ''}</span><strong>{currency(booking.grand_total)}</strong>{booking.booking_status === 'BOOKED' && booking.check_in > today && <button type="button" className="customer-cancel-link" onClick={() => cancelBooking(booking)}>Cancel booking</button>}</div>
  </article>

  return (
    <div className="customer-app">
      <aside className="customer-sidebar">
        <a className="customer-brand" href="/" aria-label="GrandVista home"><span>G</span><strong>GRANDVISTA<small>HOSPITALITY</small></strong></a>
        <div className="customer-profile-mini"><span>{initials}</span><div><strong>{name}</strong><small>CUSTOMER</small></div></div>
        <nav aria-label="Customer dashboard sections">
          <a href="#customer-overview" className="selected">Overview</a>
          <a href="#customer-reservations">My reservations</a>
          <a href="#customer-rooms">Available rooms</a>
          <a href="#customer-destinations">Explore destinations</a>
          <a href="#customer-food">Food ordering</a>
          <a href="#customer-payments">My payments</a>
          <a href="#customer-profile">My profile</a>
          <a href="#customer-history">Booking history</a>
        </nav>
        <div className="customer-sidebar-footer"><button type="button" onClick={onLogout}>Sign out <span aria-hidden="true">↗</span></button><a href="/">Return to GrandVista</a></div>
      </aside>

      <main className="customer-main">
        <header className="customer-topbar"><div><span>GRANDVISTA</span><i>/</i><strong>Guest dashboard</strong></div><a href="/rooms">Search hotels <span>→</span></a></header>
        <div className="customer-content">
          <section className="customer-welcome" id="customer-overview"><div><p className="customer-eyebrow">YOUR GRANDVISTA JOURNEY</p><h1>Welcome back, {name.split(' ')[0]}.</h1><p>Your next memorable stay is only a few thoughtful details away.</p><a className="customer-primary-link" href="/rooms">Search Hotels <span>→</span></a></div><div className="customer-welcome-art"><img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=85" alt="A warmly appointed GrandVista hotel suite" /></div></section>

          {notice && <div className="customer-notice" role="status">{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button></div>}
          {loading && <div className="customer-loading" role="status">Loading your GrandVista details…</div>}

          <section className="customer-metrics" id="customer-rooms"><article><span>AVAILABLE ROOMS</span><strong>{roomSummary.availableRooms}</strong><small>For the next available dates</small></article><article><span>UPCOMING STAYS</span><strong>{upcomingBookings.length}</strong><small>Across your reservations</small></article><article><span>PREVIOUS STAYS</span><strong>{previousBookings.length}</strong><small>Your booking history</small></article><article><span>PAYMENT RECORDS</span><strong>{payments.length}</strong><small>Successful and failed attempts</small></article></section>

          <section className="customer-section" id="customer-reservations"><div className="customer-section-heading"><div><p className="customer-eyebrow">YOUR TRAVEL PLANS</p><h2>My reservations</h2></div><div className="customer-segmented"><button type="button" className={reservationView === 'upcoming' ? 'active' : ''} onClick={() => setReservationView('upcoming')}>Upcoming <span>{upcomingBookings.length}</span></button><button type="button" className={reservationView === 'previous' ? 'active' : ''} onClick={() => setReservationView('previous')}>Previous <span>{previousBookings.length}</span></button></div></div>
            {sectionErrors.reservations && <div className="customer-error" role="alert">{sectionErrors.reservations}</div>}
            <div className="customer-booking-list">{(reservationView === 'upcoming' ? upcomingBookings : previousBookings).map(bookingCard)}{!loading && (reservationView === 'upcoming' ? upcomingBookings : previousBookings).length === 0 && <div className="customer-empty">{reservationView === 'upcoming' ? 'No upcoming reservations yet.' : 'Your previous stays will appear here.'} <a href="/rooms">Explore rooms</a></div>}</div>
          </section>

          <section className="customer-section" id="customer-destinations"><div className="customer-section-heading"><div><p className="customer-eyebrow">A PLACE FOR EVERY MOOD</p><h2>Explore destinations</h2></div><a href="/destinations">All destinations →</a></div>{sectionErrors.destinations && <div className="customer-error" role="alert">{sectionErrors.destinations}</div>}<div className="customer-destination-grid">{destinations.slice(0, 4).map((destination) => <a className="customer-destination-card" key={destination.slug} href="/destinations"><img src={destination.imageUrl} alt={destination.name} loading="lazy" /><span><small>{destination.region}</small><strong>{destination.name}</strong><i>Rooms from {currency(destination.startingPrice)}</i></span></a>)}</div></section>

          <section className="customer-section" id="customer-food"><div className="customer-section-heading"><div><p className="customer-eyebrow">A TABLE FOR EVERY HOUR</p><h2>Food ordering</h2></div><a href="/food">Full menu →</a></div>{sectionErrors.food && <div className="customer-error" role="alert">{sectionErrors.food}</div>}{foodMessage && <div className="customer-info" role="status">{foodMessage}</div>}
            <div className="customer-food-layout"><div className="customer-food-menu"><div className="customer-food-tabs">{foodCategories.map((category) => <button type="button" className={foodCategory === category ? 'active' : ''} key={category} onClick={() => setFoodCategory(category)}>{category}</button>)}</div><div className="customer-food-grid">{menu.filter((item) => item.category === foodCategory).slice(0, 3).map((item) => <article className="customer-food-card" key={item.id}><img src={item.imageUrl} alt={item.name} loading="lazy" /><div><strong>{item.name}</strong><p>{item.description}</p><footer><span>{currency(item.price)}</span><button type="button" aria-label={`Add ${item.name}`} onClick={() => addFood(item)}>Add +</button></footer></div></article>)}{menu.filter((item) => item.category === foodCategory).length === 0 && <p className="customer-empty">No menu items in this category.</p>}</div></div>
              <aside className="customer-food-cart"><div><h3>Your room-service cart</h3><span>{cartItems.reduce((sum, entry) => sum + entry.quantity, 0)} ITEMS</span></div>{cartItems.length === 0 ? <p>Your cart is empty.</p> : cartItems.map(({ item, quantity }) => <div className="customer-cart-item" key={item.id}><span>{item.name}<small>{currency(item.price)} each</small></span><div><button type="button" aria-label={`Decrease ${item.name}`} onClick={() => adjustFood(item.id, -1)}>−</button><strong>{quantity}</strong><button type="button" aria-label={`Increase ${item.name}`} onClick={() => adjustFood(item.id, 1)}>+</button></div></div>)}<label>DELIVER TO ROOM<select value={deliveryRoom} onChange={(event) => setDeliveryRoom(event.target.value)}><option value="">Select your room</option>{foodRooms.map((room) => <option value={room.roomNumber} key={room.roomNumber}>Room {room.roomNumber}</option>)}</select></label><div className="customer-cart-total"><span>Total</span><strong>{currency(foodTotal)}</strong></div><button className="customer-primary-button" type="button" disabled={!foodReady || !cartItems.length || !deliveryRoom || placingFoodOrder} onClick={placeFoodOrder}>{placingFoodOrder ? 'Placing…' : 'Place order'} <span>→</span></button>{!foodReady && <small className="customer-cart-help">Ordering is unavailable until Food Service is connected.</small>}</aside>
            </div>
            {foodOrders.length > 0 && <div className="customer-food-order-status"><h3>Recent food orders</h3>{foodOrders.slice(0, 3).map((order) => <div key={order.id}><span>{order.roomNumber} · {order.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}</span><strong>{order.status}</strong></div>)}</div>}
          </section>

          <section className="customer-section" id="customer-payments"><div className="customer-section-heading"><div><p className="customer-eyebrow">ACCOUNT ACTIVITY</p><h2>My payments</h2></div></div>{sectionErrors.payments && <div className="customer-error" role="alert">{sectionErrors.payments}</div>}<div className="customer-table-wrap"><table><thead><tr><th>DATE</th><th>BOOKING</th><th>METHOD</th><th>TRANSACTION</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}><td>{new Date(payment.created_at).toLocaleDateString('en-IN')}</td><td>{payment.booking_id}</td><td>{payment.payment_method?.replaceAll('_', ' ')}</td><td>{payment.transaction_id || '—'}</td><td>{currency(payment.amount)}</td><td><span className={`customer-status ${(payment.status || '').toLowerCase()}`}>{payment.status.replaceAll('_', ' ')}</span></td></tr>)}</tbody></table>{!loading && payments.length === 0 && <p className="customer-empty">Your payment history will appear here.</p>}</div></section>

          <section className="customer-section" id="customer-profile"><div className="customer-section-heading"><div><p className="customer-eyebrow">YOUR DETAILS</p><h2>My profile</h2></div></div><div className="customer-profile-card"><div className="customer-profile-avatar">{initials}</div><div><span>FULL NAME<strong>{user.fullName || user.name || '—'}</strong></span><span>EMAIL ADDRESS<strong>{user.email || '—'}</strong></span><span>PHONE NUMBER<strong>{user.phoneNumber || '—'}</strong></span><span>ACCOUNT TYPE<strong>{user.role || 'CUSTOMER'}</strong></span></div><a href="mailto:stay@grandvista.com?subject=Update%20my%20profile">Contact guest services to update your details</a></div></section>

          <section className="customer-section" id="customer-history"><div className="customer-section-heading"><div><p className="customer-eyebrow">EVERY STAY, ALL TOGETHER</p><h2>Booking history</h2></div><span>{bookings.length} RESERVATIONS</span></div>{sectionErrors.reservations && <div className="customer-error" role="alert">{sectionErrors.reservations}</div>}<div className="customer-table-wrap"><table><thead><tr><th>BOOKING ID</th><th>HOTEL / ROOM</th><th>DATES</th><th>PAYMENT</th><th>RESERVATION</th><th>ACTION</th></tr></thead><tbody>{bookings.map((booking) => <tr key={booking.booking_id}><td>{booking.booking_id}</td><td><strong>{booking.hotel_name}</strong><small>{booking.room_type} · Room {booking.room_number}</small></td><td>{dateLabel(booking.check_in)} – {dateLabel(booking.check_out)}</td><td>{booking.payment_status || '—'}<small>{currency(booking.grand_total)}</small></td><td><span className={`customer-status ${(booking.booking_status || '').toLowerCase()}`}>{booking.booking_status}</span>{booking.approval_status === 'PENDING' && <small>Manager approval pending</small>}</td><td>{booking.booking_status === 'BOOKED' && booking.check_in > today ? <button className="customer-cancel-button" type="button" onClick={() => cancelBooking(booking)}>Cancel</button> : '—'}</td></tr>)}</tbody></table>{!loading && bookings.length === 0 && <p className="customer-empty">No reservations found for this account.</p>}</div></section>
        </div>
      </main>
    </div>
  )
}

export default CustomerDashboard