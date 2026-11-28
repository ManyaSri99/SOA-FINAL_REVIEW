import { useEffect, useState } from 'react'
import { authService } from './authService.js'
import { managerFoodService, managerService } from './managerService.js'
import { requireArray } from './apiResponse.js'
import './ManagerPages.css'

const navigation = [
  ['overview', 'Overview', '◫'],
  ['rooms', 'Rooms', '▦'],
  ['bookings', 'Bookings', '▤'],
  ['customers', 'Customers', '♙'],
  ['food', 'Food & orders', '◈'],
  ['payments', 'Payments', '⌁'],
]

const categories = ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts', 'Beverages']
const bookingDate = (date) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const money = (amount) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0)
const dashboardDateLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

const emptyRoom = { roomNumber: '', roomType: '', hotelName: '', location: '', pricePerNight: '', weekendPrice: '', holidayPrice: '', seasonalPrice: '', seasonalStart: '', seasonalEnd: '', holidayDates: '', maxGuests: '2', description: '', facilities: '', imageId: 'photo-1611892440504-42a792e24d32' }
const emptyFood = { category: 'Breakfast', name: '', description: '', price: '', imageId: 'photo-1525351484163-7529414344d8' }

function ManagerDashboard() {
  const [manager, setManager] = useState(null)
  const [stats, setStats] = useState(null)
  const [rooms, setRooms] = useState([])
  const [roomCategories, setRoomCategories] = useState([])
  const [bookings, setBookings] = useState([])
  const [customers, setCustomers] = useState([])
  const [customerBookings, setCustomerBookings] = useState([])
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [transactionTotals, setTransactionTotals] = useState({ successful: 0, failed: 0, payAtHotel: 0, revenue: 0 })
  const [foodItems, setFoodItems] = useState([])
  const [foodOrders, setFoodOrders] = useState([])
  const [foodServiceError, setFoodServiceError] = useState('')
  const [activeTab, setActiveTab] = useState('overview')
  const [bookingSearch, setBookingSearch] = useState('')
  const [transactionFilter, setTransactionFilter] = useState('')
  const [roomForm, setRoomForm] = useState(emptyRoom)
  const [foodForm, setFoodForm] = useState(emptyFood)
  const [editingRoom, setEditingRoom] = useState('')
  const [editingFood, setEditingFood] = useState('')
  const [categoryDraft, setCategoryDraft] = useState('')
  const [foodOrderDrafts, setFoodOrderDrafts] = useState({})
  const [loading, setLoading] = useState(true)
  const [panelLoading, setPanelLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([authService.getSession(), managerService.stats()])
      .then(([session, dashboardStats]) => {
        if (!active) return
        const currentManager = session.user || session
        if (String(currentManager.role || '').toUpperCase() !== 'MANAGER') {
          setError('Manager access is restricted to accounts assigned the MANAGER role.')
          return
        }
        setManager(currentManager)
        setStats({
          ...dashboardStats,
          monthlyRevenue: requireArray(dashboardStats.monthlyRevenue, 'Manager Service monthly revenue'),
        })
      })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function loadRooms() {
    const result = await managerService.rooms()
    const roomList = requireArray(result.rooms, 'Manager Service rooms')
      .map((room) => ({
        ...room,
        facilities: requireArray(room.facilities, 'Manager Service room facilities'),
        holidayDates: requireArray(room.holidayDates, 'Manager Service room holiday dates'),
      }))
    setRooms(roomList)
    setRoomCategories(requireArray(result.categories, 'Manager Service room categories'))
  }

  async function loadBookings(search = bookingSearch) {
    const result = await managerService.bookings(search)
    setBookings(requireArray(result.bookings, 'Manager Service bookings'))
  }

  async function loadCustomers() {
    const result = await managerService.customers()
    setCustomers(requireArray(result.customers, 'Manager Service customers'))
  }

  async function loadCustomerBookings(customer) {
    setSelectedCustomer(customer)
    setCustomerBookings([])
    setError('')
    try {
      const result = await managerService.customerBookings(customer.id)
      setCustomerBookings(requireArray(result.bookings, 'Manager Service customer bookings'))
    } catch (loadError) {
      setError(loadError.message)
    }
  }

  async function loadFood() {
    setFoodServiceError('')
    const [menuResult, orderResult] = await Promise.all([
      managerFoodService.menu(),
      managerFoodService.orders(),
    ])
    setFoodItems(requireArray(menuResult.items, 'Food Service menu'))
    setFoodOrders(requireArray(orderResult.orders, 'Food Service orders')
      .map((order) => ({ ...order, items: requireArray(order.items, 'Food Service order items') })))
  }

  async function loadTransactions(filter = transactionFilter) {
    const result = await managerService.transactions(filter)
    setTransactions(requireArray(result.transactions, 'Manager Service transactions'))
    setTransactionTotals(result.totals)
  }

  async function refreshStats() {
    const result = await managerService.stats()
    setStats({
      ...result,
      monthlyRevenue: requireArray(result.monthlyRevenue, 'Manager Service monthly revenue'),
    })
  }

  async function changeTab(tab) {
    setActiveTab(tab)
    setError('')
    setNotice('')
    if (tab === 'overview') return
    setPanelLoading(true)
    try {
      if (tab === 'rooms') await loadRooms()
      if (tab === 'bookings') await loadBookings('')
      if (tab === 'customers') await loadCustomers()
      if (tab === 'food') {
        try { await loadFood() } catch (loadError) { setFoodServiceError(loadError.message) }
      }
      if (tab === 'payments') await loadTransactions('')
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setPanelLoading(false)
    }
  }

  async function saveRoom(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...roomForm,
        pricePerNight: Number(roomForm.pricePerNight),
        weekendPrice: roomForm.weekendPrice === '' ? null : Number(roomForm.weekendPrice),
        holidayPrice: roomForm.holidayPrice === '' ? null : Number(roomForm.holidayPrice),
        seasonalPrice: roomForm.seasonalPrice === '' ? null : Number(roomForm.seasonalPrice),
        holidayDates: roomForm.holidayDates ? roomForm.holidayDates.split(',').map((date) => date.trim()).filter(Boolean) : [],
        maxGuests: Number(roomForm.maxGuests),
        facilities: roomForm.facilities.split(',').map((item) => item.trim()).filter(Boolean),
      }
      if (editingRoom) await managerService.updateRoom(editingRoom, payload)
      else await managerService.createRoom(payload)
      setNotice(editingRoom ? 'Room details updated.' : 'Room added to inventory.')
      setRoomForm(emptyRoom)
      setEditingRoom('')
      await Promise.all([loadRooms(), refreshStats()])
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggleRoomAvailability(room) {
    setError('')
    try {
      await managerService.setRoomAvailability(room.id, !room.isAvailable)
      setNotice(`Room ${room.roomNumber} marked ${room.isAvailable ? 'unavailable' : 'available'}.`)
      await Promise.all([loadRooms(), refreshStats()])
    } catch (actionError) { setError(actionError.message) }
  }

  async function removeRoom(room) {
    setError('')
    try {
      await managerService.deleteRoom(room.id)
      setNotice(`Room ${room.roomNumber} removed from inventory.`)
      await Promise.all([loadRooms(), refreshStats()])
    } catch (actionError) { setError(actionError.message) }
  }

  async function addCategory(event) {
    event.preventDefault()
    try {
      await managerService.addCategory(categoryDraft)
      setCategoryDraft('')
      setNotice('Room category added.')
      await Promise.all([loadRooms(), refreshStats()])
    } catch (actionError) { setError(actionError.message) }
  }

  async function removeCategory(name) {
    try {
      await managerService.deleteCategory(name)
      setNotice(`${name} category removed.`)
      await Promise.all([loadRooms(), refreshStats()])
    } catch (actionError) { setError(actionError.message) }
  }

  async function updateBooking(booking, action) {
    try {
      await managerService.bookingAction(booking.booking_id, action)
      const actionMessages = {
        approve: `Booking ${booking.booking_id} approved.`,
        cancel: `Booking ${booking.booking_id} cancelled.`,
        checkin: `Guest in booking ${booking.booking_id} checked in.`,
        checkout: `Guest in booking ${booking.booking_id} checked out.`,
      }
      setNotice(actionMessages[action])
      await Promise.all([loadBookings(), refreshStats()])
    } catch (actionError) { setError(actionError.message) }
  }

  async function saveFood(event) {
    event.preventDefault()
    setSaving(true)
    setFoodServiceError('')
    try {
      const payload = { ...foodForm, price: Number(foodForm.price) }
      if (editingFood) await managerFoodService.updateItem(editingFood, payload)
      else await managerFoodService.createItem(payload)
      setFoodForm(emptyFood)
      setEditingFood('')
      setNotice(editingFood ? 'Food item updated.' : 'Food item added to menu.')
      await loadFood()
    } catch (saveError) { setFoodServiceError(saveError.message) }
    finally { setSaving(false) }
  }

  async function removeFood(item) {
    try {
      await managerFoodService.deleteItem(item.id)
      setNotice(`${item.name} removed from the menu.`)
      await loadFood()
    } catch (actionError) { setFoodServiceError(actionError.message) }
  }

  async function updateFoodOrder(orderId) {
    const status = foodOrderDrafts[orderId]
    try {
      await managerFoodService.updateOrder(orderId, status)
      setNotice(`Food order ${orderId} updated to ${status}.`)
      await loadFood()
    } catch (actionError) { setFoodServiceError(actionError.message) }
  }

  async function signOut() {
    await authService.logout().catch(() => {})
    window.location.assign('/login')
  }

  if (loading) return <main className="manager-loading">Loading manager workspace…</main>
  if (error && !manager) return <main className="manager-denied"><div><p className="manager-kicker">MANAGER ACCESS</p><h1>Sign in to continue.</h1><p>{error}</p><a href="/login">Manager login</a><a href="/">Return home</a></div></main>

  const maxRevenue = Math.max(1, ...(stats?.monthlyRevenue || []).map((month) => month.revenue))

  return (
    <div className="manager-app">
      <aside className="manager-sidebar">
        <a className="manager-brand" href="/" aria-label="GrandVista home"><span>G</span><strong>GRANDVISTA<small>OPERATIONS</small></strong></a>
        <p className="manager-side-label">WORKSPACE</p>
        <nav aria-label="Manager dashboard">
          {navigation.map(([id, label, icon]) => <button type="button" className={activeTab === id ? 'active' : ''} key={id} onClick={() => changeTab(id)}><span aria-hidden="true">{icon}</span>{label}</button>)}
        </nav>
        <div className="manager-sidebar-bottom"><div className="manager-profile"><span>{(manager?.fullName || 'M').slice(0, 1).toUpperCase()}</span><div><strong>{manager?.fullName || 'Hotel Manager'}</strong><small>MANAGER</small></div></div><button type="button" onClick={signOut}>Sign out <span aria-hidden="true">↗</span></button><a href="/">View guest site</a></div>
      </aside>

      <main className="manager-main">
        <header className="manager-topbar"><div><span>GRANDVISTA</span><i>/</i><strong>{navigation.find(([id]) => id === activeTab)?.[1]}</strong></div><span className="manager-system-status"><i /> SERVICE ONLINE</span></header>
        <div className="manager-content">
          <div className="manager-page-heading"><div><p className="manager-kicker">HOTEL MANAGEMENT</p><h1>{activeTab === 'overview' ? `Good day, ${(manager?.fullName || 'Manager').split(' ')[0]}.` : navigation.find(([id]) => id === activeTab)?.[1]}</h1><p>{activeTab === 'overview' ? 'Here’s what’s happening across your hotel today.' : `Manage ${navigation.find(([id]) => id === activeTab)?.[1].toLowerCase()} for your GrandVista property.`}</p></div><span>{dashboardDateLabel}</span></div>

          {notice && <div className="manager-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}
          {error && <div className="manager-error" role="alert">{error}<button type="button" aria-label="Dismiss error" onClick={() => setError('')}>×</button></div>}
          {panelLoading && <div className="manager-inline-loading" role="status">Loading {activeTab}…</div>}

          {activeTab === 'overview' && <section className="manager-overview">
            <div className="manager-stat-grid">
              <article><span>TOTAL ROOMS</span><strong>{stats?.rooms.total ?? 0}</strong><small>Active inventory</small></article>
              <article><span>AVAILABLE ROOMS</span><strong>{stats?.rooms.available ?? 0}</strong><small>Ready to reserve</small></article>
              <article><span>BOOKED ROOMS</span><strong>{stats?.rooms.booked ?? 0}</strong><small>Upcoming stays</small></article>
              <article><span>OCCUPIED ROOMS</span><strong>{stats?.rooms.occupied ?? 0}</strong><small>Currently checked in</small></article>
              <article><span>TOTAL BOOKINGS</span><strong>{stats?.totalBookings ?? 0}</strong><small>{stats?.pendingApproval ?? 0} pending approval</small></article>
              <article><span>TOTAL REVENUE</span><strong>{money(stats?.totalRevenue)}</strong><small>Successful payments</small></article>
            </div>
            <div className="manager-overview-grid">
              <section className="manager-panel manager-chart-panel"><div className="manager-panel-heading"><div><h2>Revenue overview</h2><p>Successful payments by month</p></div><span>INR · LAST 6 MONTHS</span></div>
                {(stats?.monthlyRevenue || []).length === 0 ? <div className="manager-chart-empty">Revenue activity will appear here after successful payments.</div> : <div className="manager-chart">{stats.monthlyRevenue.map((month) => <div className="manager-chart-column" key={month.month}><div className="manager-chart-value">{money(month.revenue)}</div><div className="manager-chart-bar-wrap"><div className="manager-chart-bar" style={{ height: `${Math.max(4, month.revenue / maxRevenue * 100)}%` }} /></div><small>{month.month}</small></div>)}</div>}
              </section>
              <section className="manager-panel manager-room-status"><div className="manager-panel-heading"><div><h2>Room status</h2><p>Today’s room inventory</p></div><button type="button" onClick={() => changeTab('rooms')}>Manage rooms →</button></div>
                {[
                  ['Available', stats?.rooms.available || 0, 'available'],
                  ['Booked', stats?.rooms.booked || 0, 'booked'],
                  ['Occupied', stats?.rooms.occupied || 0, 'occupied'],
                  ['Unavailable', stats?.rooms.unavailable || 0, 'offline'],
                ].map(([label, count, className]) => <div className="manager-status-row" key={label}><span><i className={className} />{label}</span><strong>{count}</strong><div><span style={{ width: `${stats?.rooms.total ? count / stats.rooms.total * 100 : 0}%` }} /></div></div>)}
              </section>
            </div>
          </section>}

          {activeTab === 'rooms' && <section className="manager-rooms-section">
            <div className="manager-panel"><div className="manager-panel-heading"><div><h2>{editingRoom ? 'Edit room' : 'Add a room'}</h2><p>Update room details, nightly price, and facilities.</p></div></div>
              <form className="manager-form-grid" onSubmit={saveRoom}>
                <label>Room number<input value={roomForm.roomNumber} onChange={(event) => setRoomForm({ ...roomForm, roomNumber: event.target.value })} required /></label>
                <label>Room category<select value={roomForm.roomType} onChange={(event) => setRoomForm({ ...roomForm, roomType: event.target.value })} required><option value="">Select category</option>{roomCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
                <label>Hotel name<input value={roomForm.hotelName} onChange={(event) => setRoomForm({ ...roomForm, hotelName: event.target.value })} required /></label>
                <label>Location<input value={roomForm.location} onChange={(event) => setRoomForm({ ...roomForm, location: event.target.value })} required /></label>
                <label>Price per night (₹)<input type="number" min="1" value={roomForm.pricePerNight} onChange={(event) => setRoomForm({ ...roomForm, pricePerNight: event.target.value })} required /></label>
                <label>Weekend price (₹)<input type="number" min="1" value={roomForm.weekendPrice} onChange={(event) => setRoomForm({ ...roomForm, weekendPrice: event.target.value })} placeholder="Optional" /></label>
                <label>Holiday price (₹)<input type="number" min="1" value={roomForm.holidayPrice} onChange={(event) => setRoomForm({ ...roomForm, holidayPrice: event.target.value })} placeholder="Optional" /></label>
                <label>Seasonal price (₹)<input type="number" min="1" value={roomForm.seasonalPrice} onChange={(event) => setRoomForm({ ...roomForm, seasonalPrice: event.target.value })} placeholder="Optional" /></label>
                <label>Seasonal start<input type="date" value={roomForm.seasonalStart} onChange={(event) => setRoomForm({ ...roomForm, seasonalStart: event.target.value })} /></label>
                <label>Seasonal end<input type="date" value={roomForm.seasonalEnd} onChange={(event) => setRoomForm({ ...roomForm, seasonalEnd: event.target.value })} /></label>
                <label>Image ID<input value={roomForm.imageId} onChange={(event) => setRoomForm({ ...roomForm, imageId: event.target.value })} required /></label>
                <label>Maximum guests<input type="number" min="1" max="20" value={roomForm.maxGuests} onChange={(event) => setRoomForm({ ...roomForm, maxGuests: event.target.value })} required /></label>
                <label className="wide-field">Holiday dates, comma separated (YYYY-MM-DD)<input value={roomForm.holidayDates} onChange={(event) => setRoomForm({ ...roomForm, holidayDates: event.target.value })} placeholder="2026-12-25, 2027-01-01" /></label>
                <label className="wide-field">Room description<textarea value={roomForm.description} onChange={(event) => setRoomForm({ ...roomForm, description: event.target.value })} maxLength={1000} /></label>
                <label className="wide-field">Facilities, comma separated<input value={roomForm.facilities} onChange={(event) => setRoomForm({ ...roomForm, facilities: event.target.value })} placeholder="King bed, Wi-Fi, City view" /></label>
                <div className="manager-form-actions"><button className="manager-primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : editingRoom ? 'Save changes' : 'Add room'}</button>{editingRoom && <button className="manager-secondary-button" type="button" onClick={() => { setEditingRoom(''); setRoomForm(emptyRoom) }}>Cancel edit</button>}</div>
              </form>
            </div>

            <div className="manager-panel manager-category-panel"><div className="manager-panel-heading"><div><h2>Room categories</h2><p>Categories currently available for inventory.</p></div></div><form onSubmit={addCategory}><input aria-label="New room category" value={categoryDraft} onChange={(event) => setCategoryDraft(event.target.value)} placeholder="New category name" required /><button className="manager-secondary-button" type="submit">Add category</button></form><div className="manager-category-list">{roomCategories.map((category) => <span key={category}>{category}<button type="button" aria-label={`Remove ${category}`} onClick={() => removeCategory(category)}>×</button></span>)}</div></div>

            <section className="manager-panel manager-table-panel"><div className="manager-panel-heading"><div><h2>Room inventory</h2><p>{rooms.length} active rooms</p></div></div><div className="manager-table-scroll"><table><thead><tr><th>ROOM</th><th>PROPERTY</th><th>CATEGORY</th><th>PRICE / NIGHT</th><th>AVAILABILITY</th><th>ACTIONS</th></tr></thead><tbody>{rooms.map((room) => <tr key={room.id}><td><strong>{room.roomNumber}</strong><small>{room.location}</small></td><td>{room.hotelName}</td><td>{room.roomType}</td><td>{money(room.pricePerNight)}</td><td><span className={`manager-pill ${room.isAvailable ? 'approved' : 'cancelled'}`}>{room.isAvailable ? 'Available' : 'Unavailable'}</span></td><td><div className="manager-row-actions"><button type="button" onClick={() => { setEditingRoom(room.id); setRoomForm({ ...emptyRoom, ...room, pricePerNight: String(room.pricePerNight), weekendPrice: room.weekendPrice == null ? '' : String(room.weekendPrice), holidayPrice: room.holidayPrice == null ? '' : String(room.holidayPrice), seasonalPrice: room.seasonalPrice == null ? '' : String(room.seasonalPrice), seasonalStart: room.seasonalStart || '', seasonalEnd: room.seasonalEnd || '', holidayDates: (room.holidayDates || []).join(', '), maxGuests: String(room.maxGuests), description: room.description || '', facilities: room.facilities.join(', ') }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</button><button type="button" onClick={() => toggleRoomAvailability(room)}>{room.isAvailable ? 'Take offline' : 'Set available'}</button><button type="button" className="danger-action" onClick={() => removeRoom(room)}>Remove</button></div></td></tr>)}</tbody></table>{rooms.length === 0 && <p className="manager-table-empty">No active rooms found.</p>}</div></section>
          </section>}

          {activeTab === 'bookings' && <section className="manager-panel manager-table-panel"><div className="manager-panel-heading"><div><h2>Booking management</h2><p>Review, approve, check in, and check out guests.</p></div><form className="manager-search" onSubmit={(event) => { event.preventDefault(); loadBookings() }}><input aria-label="Search bookings" value={bookingSearch} onChange={(event) => setBookingSearch(event.target.value)} placeholder="Booking ID, room, or email" /><button type="submit">Search</button></form></div><div className="manager-table-scroll"><table><thead><tr><th>BOOKING / STAY</th><th>GUEST</th><th>ROOM</th><th>PAYMENT</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{bookings.map((booking) => <tr key={booking.booking_id}><td><strong>{booking.booking_id}</strong><small>{bookingDate(booking.check_in)} – {bookingDate(booking.check_out)}</small></td><td><strong>{booking.customer_name}</strong><small>{booking.customer_email}<br />{booking.customer_phone}</small></td><td>{booking.room_number} · {booking.room_type}<small>{booking.hotel_name}</small></td><td><strong>{booking.payment_status || '—'}</strong><small>{booking.grand_total ? money(booking.grand_total) : ''}</small></td><td><span className={`manager-pill ${(booking.display_status || booking.approval_status).toLowerCase().replaceAll('_', '-')}`}>{booking.display_status || booking.approval_status}</span></td><td><div className="manager-row-actions">{booking.approval_status === 'PENDING' && <button type="button" onClick={() => updateBooking(booking, 'approve')}>Approve</button>}{booking.approval_status === 'APPROVED' && !booking.checked_in_at && <button type="button" onClick={() => updateBooking(booking, 'checkin')}>Check in</button>}{booking.checked_in_at && !booking.checked_out_at && <button type="button" onClick={() => updateBooking(booking, 'checkout')}>Check out</button>}{booking.booking_status !== 'CANCELLED' && !booking.checked_in_at && <button type="button" className="danger-action" onClick={() => updateBooking(booking, 'cancel')}>Cancel</button>}</div></td></tr>)}</tbody></table>{bookings.length === 0 && <p className="manager-table-empty">No bookings match your search.</p>}</div></section>}

          {activeTab === 'customers' && <section className="manager-overview-grid">
            <section className="manager-panel manager-table-panel"><div className="manager-panel-heading"><div><h2>Customers</h2><p>{customers.length} registered guests</p></div></div><div className="manager-table-scroll"><table><thead><tr><th>CUSTOMER</th><th>CONTACT</th><th>TOTAL STAYS</th><th>UPCOMING</th><th>ACTION</th></tr></thead><tbody>{customers.map((customer) => <tr key={customer.id}><td><strong>{customer.fullName}</strong></td><td><small>{customer.email}<br />{customer.phoneNumber}</small></td><td>{customer.totalReservations}</td><td>{customer.upcomingReservations}</td><td><button className="manager-secondary-button" type="button" onClick={() => loadCustomerBookings(customer)}>View bookings</button></td></tr>)}</tbody></table>{customers.length === 0 && <p className="manager-table-empty">No customers found.</p>}</div></section>
            <section className="manager-panel"><div className="manager-panel-heading"><div><h2>{selectedCustomer ? selectedCustomer.fullName : 'Guest bookings'}</h2><p>{selectedCustomer ? selectedCustomer.email : 'Select a customer to view stays.'}</p></div></div>{selectedCustomer ? customerBookings.length ? <div className="manager-customer-bookings">{customerBookings.map((booking) => <article key={booking.bookingId}><strong>{booking.bookingId}</strong><small>{booking.hotelName} · Room {booking.roomNumber}</small><small>{bookingDate(booking.checkIn)} – {bookingDate(booking.checkOut)}</small><span className={`manager-pill ${(booking.approvalStatus || booking.bookingStatus).toLowerCase()}`}>{booking.approvalStatus || booking.bookingStatus}</span></article>)}</div> : <p className="manager-table-empty">This guest has no reservations.</p> : <p className="manager-table-empty">Choose a customer from the list.</p>}</section>
          </section>}

          {activeTab === 'food' && <section className="manager-food-section">
            <div className="manager-panel"><div className="manager-panel-heading"><div><h2>{editingFood ? 'Edit food item' : 'Add food item'}</h2><p>Menu changes are saved in the Food Service.</p></div></div><form className="manager-form-grid" onSubmit={saveFood}><label>Food name<input value={foodForm.name} onChange={(event) => setFoodForm({ ...foodForm, name: event.target.value })} required /></label><label>Category<select value={foodForm.category} onChange={(event) => setFoodForm({ ...foodForm, category: event.target.value })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label><label>Price (₹)<input type="number" min="1" value={foodForm.price} onChange={(event) => setFoodForm({ ...foodForm, price: event.target.value })} required /></label><label>Image ID<input value={foodForm.imageId} onChange={(event) => setFoodForm({ ...foodForm, imageId: event.target.value })} required /></label><label className="wide-field">Description<input value={foodForm.description} onChange={(event) => setFoodForm({ ...foodForm, description: event.target.value })} required /></label><div className="manager-form-actions"><button className="manager-primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : editingFood ? 'Save changes' : 'Add to menu'}</button>{editingFood && <button className="manager-secondary-button" type="button" onClick={() => { setEditingFood(''); setFoodForm(emptyFood) }}>Cancel edit</button>}</div></form></div>
            {foodServiceError && <div className="manager-warning" role="alert">Food Service is not connected: {foodServiceError}</div>}
            <section className="manager-panel manager-table-panel"><div className="manager-panel-heading"><div><h2>Menu items</h2><p>{foodItems.length} items in Food Service</p></div></div><div className="manager-table-scroll"><table><thead><tr><th>ITEM</th><th>CATEGORY</th><th>PRICE</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{foodItems.map((item) => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.description}</small></td><td>{item.category}</td><td>{money(item.price)}</td><td><span className={`manager-pill ${item.isAvailable ? 'approved' : 'cancelled'}`}>{item.isAvailable ? 'Available' : 'Hidden'}</span></td><td><div className="manager-row-actions"><button type="button" onClick={() => { setEditingFood(item.id); setFoodForm({ id: item.id, name: item.name, category: item.category, description: item.description, price: String(item.price), imageId: item.imageUrl.split('/').pop().split('?')[0] }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Edit</button>{item.isAvailable && <button type="button" className="danger-action" onClick={() => removeFood(item)}>Remove</button>}</div></td></tr>)}</tbody></table>{foodItems.length === 0 && <p className="manager-table-empty">Menu records appear when MySQL is configured.</p>}</div></section>
            <section className="manager-panel manager-table-panel"><div className="manager-panel-heading"><div><h2>Customer food orders</h2><p>Update preparation and delivery status.</p></div></div><div className="manager-table-scroll"><table><thead><tr><th>ORDER / CUSTOMER</th><th>ROOM</th><th>ITEMS</th><th>TOTAL</th><th>STATUS</th><th>UPDATE</th></tr></thead><tbody>{foodOrders.map((order) => <tr key={order.id}><td><strong>{order.id}</strong><small>{order.customer?.fullName || 'Guest'} · {order.customer?.email || 'Customer details unavailable'}</small></td><td>{order.roomNumber}</td><td>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}</td><td>{money(order.totalPrice)}</td><td><span className={`manager-pill ${order.status.toLowerCase()}`}>{order.status}</span></td><td><div className="manager-row-actions"><select aria-label={`Status for order ${order.id}`} value={foodOrderDrafts[order.id] || order.status} onChange={(event) => setFoodOrderDrafts({ ...foodOrderDrafts, [order.id]: event.target.value })}>{['Pending', 'Preparing', 'Delivered', 'Cancelled'].map((status) => <option key={status}>{status}</option>)}</select><button type="button" onClick={() => updateFoodOrder(order.id)}>Save</button></div></td></tr>)}</tbody></table>{foodOrders.length === 0 && <p className="manager-table-empty">No food orders found.</p>}</div></section>
          </section>}

          {activeTab === 'payments' && <section className="manager-payments"><div className="manager-stat-grid manager-payment-stats"><article><span>SUCCESSFUL</span><strong>{transactionTotals.successful}</strong><small>Payments received</small></article><article><span>FAILED</span><strong>{transactionTotals.failed}</strong><small>Declined attempts</small></article><article><span>PAY AT HOTEL</span><strong>{transactionTotals.payAtHotel}</strong><small>Due at property</small></article><article><span>TOTAL REVENUE</span><strong>{money(transactionTotals.revenue)}</strong><small>Successful payments only</small></article></div><section className="manager-panel manager-table-panel"><div className="manager-panel-heading"><div><h2>Transactions</h2><p>Successful and failed payment attempts.</p></div><select aria-label="Filter transactions" value={transactionFilter} onChange={async (event) => { setTransactionFilter(event.target.value); setPanelLoading(true); try { await loadTransactions(event.target.value) } catch (loadError) { setError(loadError.message) } finally { setPanelLoading(false) } }}><option value="">All transactions</option><option value="PAID">Successful</option><option value="FAILED">Failed</option><option value="PAY_AT_HOTEL">Pay at hotel</option></select></div><div className="manager-table-scroll"><table><thead><tr><th>TRANSACTION</th><th>BOOKING</th><th>CUSTOMER</th><th>METHOD</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>{transactions.map((transaction) => <tr key={transaction.id}><td><strong>{transaction.transaction_id || '—'}</strong><small>{new Date(transaction.created_at).toLocaleString()}</small></td><td>{transaction.booking_id}</td><td><strong>{transaction.customer_name || 'Customer'}</strong><small>{transaction.customer_email || ''}</small></td><td>{transaction.payment_method.replaceAll('_', ' ')}</td><td>{money(transaction.amount)}</td><td><span className={`manager-pill ${transaction.status.toLowerCase()}`}>{transaction.status.replaceAll('_', ' ')}</span></td></tr>)}</tbody></table>{transactions.length === 0 && <p className="manager-table-empty">No transactions found.</p>}</div></section></section>}
        </div>
      </main>
    </div>
  )
}

export default ManagerDashboard