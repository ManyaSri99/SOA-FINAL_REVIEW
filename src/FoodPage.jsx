import { useEffect, useState } from 'react'
import { authService } from './authService.js'
import { foodService } from './foodService.js'
import { requireArray } from './apiResponse.js'
import './FoodPage.css'

const categories = ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts', 'Beverages']
const formatPrice = (price) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
}).format(price)

function FoodPage() {
  const [menu, setMenu] = useState([])
  const [rooms, setRooms] = useState([])
  const [orders, setOrders] = useState([])
  const [category, setCategory] = useState('Breakfast')
  const [cart, setCart] = useState({})
  const [roomNumber, setRoomNumber] = useState('')
  const [user, setUser] = useState(null)
  const [serviceReady, setServiceReady] = useState(false)
  const [serviceMessage, setServiceMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [placingOrder, setPlacingOrder] = useState(false)
  const [notice, setNotice] = useState(null)
  const [orderStatusDraft, setOrderStatusDraft] = useState({})
  const [updatingOrder, setUpdatingOrder] = useState('')

  useEffect(() => {
    let active = true
    foodService.menu()
      .then((result) => {
        if (!active) return
        setMenu(requireArray(result.items, 'Food Service menu'))
        setServiceReady(Boolean(result.serviceReady))
        if (!result.serviceReady) setServiceMessage(result.message || 'Food Ordering Service is unavailable.')
      })
      .catch((error) => { if (active) setServiceMessage(error.message) })
      .finally(() => { if (active) setLoading(false) })

    foodService.rooms()
      .then((result) => { if (active) setRooms(requireArray(result.rooms, 'Food Service rooms')) })
      .catch((error) => { if (active) setNotice({ type: 'error', text: error.message }) })

    authService.getSession()
      .then((result) => {
        if (!active) return
        const currentUser = result.user || result
        setUser(currentUser)
        return foodService.orders()
          .then((orderResult) => {
            const orderList = requireArray(orderResult.orders, 'Food Service orders')
              .map((order) => ({ ...order, items: requireArray(order.items, 'Food Service order items') }))
            if (active) setOrders(orderList)
          })
          .catch((error) => { if (active && error.status !== 503) setNotice({ type: 'error', text: error.message }) })
      })
      .catch(() => { if (active) setUser(null) })

    return () => { active = false }
  }, [])

  const visibleMenu = menu.filter((item) => item.category === category)
  const cartItems = Object.values(cart)
  const totalPrice = cartItems.reduce((total, entry) => total + entry.item.price * entry.quantity, 0)

  function addToCart(item) {
    setCart((current) => ({
      ...current,
      [item.id]: { item, quantity: (current[item.id]?.quantity || 0) + 1 },
    }))
    setNotice(null)
  }

  function changeQuantity(itemId, amount) {
    setCart((current) => {
      const next = { ...current }
      const quantity = (next[itemId]?.quantity || 0) + amount
      if (quantity <= 0) delete next[itemId]
      else next[itemId] = { ...next[itemId], quantity }
      return next
    })
  }

  function removeFromCart(itemId) {
    setCart((current) => {
      const next = { ...current }
      delete next[itemId]
      return next
    })
  }

  async function placeOrder() {
    if (!user) {
      setNotice({ type: 'error', text: 'Sign in to place your room-service order.' })
      return
    }
    if (!serviceReady) {
      setNotice({ type: 'error', text: serviceMessage || 'Ordering is temporarily unavailable.' })
      return
    }
    if (!roomNumber || cartItems.length === 0) return

    setPlacingOrder(true)
    setNotice(null)
    try {
      const result = await foodService.placeOrder({
        roomNumber,
        items: cartItems.map(({ item, quantity }) => ({ foodId: item.id, quantity })),
      })
      const order = {
        ...result.order,
        items: requireArray(result.order?.items, 'Food Service order items'),
      }
      setOrders((current) => [order, ...current])
      setCart({})
      setNotice({ type: 'success', text: `Order placed for room ${roomNumber}. Status: Pending.` })
    } catch (error) {
      setNotice({
        type: 'error',
        text: error.status === 401 ? 'Your session expired. Sign in again to place this order.' : error.message,
        needsLogin: error.status === 401,
      })
    } finally {
      setPlacingOrder(false)
    }
  }

  async function updateOrderStatus(orderId) {
    const status = orderStatusDraft[orderId]
    if (!status) return
    setUpdatingOrder(orderId)
    setNotice(null)
    try {
      const result = await foodService.updateStatus(orderId, status)
      setOrders((current) => current.map((order) => order.id === orderId ? { ...order, status: result.status } : order))
    } catch (error) {
      setNotice({ type: 'error', text: error.message })
    } finally {
      setUpdatingOrder('')
    }
  }

  return (
    <div className="grandvista food-page">
      <header className="gv-header">
        <a className="gv-brand" href="/" aria-label="GrandVista home"><span className="gv-monogram">G</span><span>GRANDVISTA<small>HOSPITALITY</small></span></a>
        <nav className="gv-nav" aria-label="Main navigation"><a href="/">Home</a><a href="/rooms">Hotels</a><a href="/destinations">Destinations</a><a className="current" href="/food">Food</a><a href="/dashboard/customer">My Bookings</a></nav>
        <div className="gv-account"><a href="/login">Login</a><a className="gv-register" href="/register">Register</a></div>
      </header>

      <main>
        <section className="food-masthead"><div><p className="gv-eyebrow">A table for every hour</p><h1>Room service,<br /><em>beautifully done.</em></h1><p>Good food, brought to your door. Made with care, served when you’re ready.</p></div><span>GRANDVISTA · IN-ROOM DINING <i>✦</i></span></section>

        <section className="food-layout gv-section">
          <div className="food-menu-column">
            <div className="food-category-tabs" role="tablist" aria-label="Food category">
              {categories.map((item) => <button type="button" role="tab" aria-selected={category === item} className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>{item}</button>)}
            </div>
            {serviceMessage && <div className="food-service-warning" role="status">{serviceMessage}</div>}
            {loading && <div className="food-empty" role="status">Preparing the menu…</div>}
            {!loading && visibleMenu.length === 0 && <div className="food-empty">No dishes are listed in this category just yet.</div>}
            {!loading && visibleMenu.length > 0 && <div className="food-menu-grid">{visibleMenu.map((item) => <article className="food-card" key={item.id}>
              <div className="food-card-image"><img src={item.imageUrl} alt={item.name} loading="lazy" /><span>{item.category}</span></div>
              <div className="food-card-copy"><h2>{item.name}</h2><p>{item.description}</p><div><strong>{formatPrice(item.price)}</strong><button type="button" onClick={() => addToCart(item)} aria-label={`Add ${item.name} to cart`}>Add to Cart <span aria-hidden="true">+</span></button></div></div>
            </article>)}</div>}
          </div>

          <aside className="food-cart" aria-labelledby="food-cart-title">
            <div className="food-cart-heading"><div><p className="gv-eyebrow">Made for your stay</p><h2 id="food-cart-title">Your order</h2></div><span>{cartItems.reduce((sum, entry) => sum + entry.quantity, 0)} ITEMS</span></div>
            {cartItems.length === 0 ? <p className="food-cart-empty">Your cart is waiting for something lovely.</p> : <div className="food-cart-items">{cartItems.map(({ item, quantity }) => <div className="food-cart-item" key={item.id}>
              <div className="food-cart-item-title"><strong>{item.name}</strong><button type="button" onClick={() => removeFromCart(item.id)} aria-label={`Remove ${item.name}`}>Remove</button></div>
              <div className="food-cart-item-bottom"><div className="food-quantity"><button type="button" onClick={() => changeQuantity(item.id, -1)} aria-label={`Decrease ${item.name} quantity`}>−</button><span>{quantity}</span><button type="button" onClick={() => changeQuantity(item.id, 1)} aria-label={`Increase ${item.name} quantity`}>+</button></div><strong>{formatPrice(item.price * quantity)}</strong></div>
            </div>)}</div>}
            <label className="food-room-select">DELIVER TO ROOM<select value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)}><option value="">Select your room</option>{rooms.map((room) => <option value={room.roomNumber} key={room.roomNumber}>Room {room.roomNumber}</option>)}</select></label>
            {!user && <p className="food-auth-note">Please <a href="/login">sign in</a> before placing your order.</p>}
            <div className="food-total"><span>Total</span><strong>{formatPrice(totalPrice)}</strong></div>
            {notice && <div className={`food-notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.text}{notice.needsLogin && <> <a href="/login">Login</a></>}</div>}
            <button className="food-place-order" type="button" disabled={placingOrder || !cartItems.length || !roomNumber || !serviceReady} onClick={placeOrder}>{placingOrder ? 'Placing order…' : 'Place Order'} <span aria-hidden="true">→</span></button>
            <p className="food-cart-footnote">Orders are prepared fresh and delivered to your room.</p>
          </aside>
        </section>

        {user && <section className="food-orders gv-section"><div className="food-orders-heading"><div><p className="gv-eyebrow">For this stay</p><h2>Your orders</h2></div><span>{orders.length} ORDERS</span></div>
          {orders.length === 0 ? <p className="food-cart-empty">Your placed orders and their status will appear here.</p> : <div className="food-order-list">{orders.map((order) => <article className="food-order-card" key={order.id}><div className="food-order-main"><div><span>ROOM {order.roomNumber} · {new Date(order.createdAt).toLocaleString()}</span><strong>{order.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}</strong></div><span className={`food-status ${order.status.toLowerCase()}`}>{order.status}</span></div><div className="food-order-bottom"><strong>{formatPrice(order.totalPrice)}</strong>{['MANAGER', 'ADMIN'].includes(user.role) && <div className="food-status-controls"><select aria-label={`Update status for order ${order.id}`} value={orderStatusDraft[order.id] || order.status} onChange={(event) => setOrderStatusDraft((current) => ({ ...current, [order.id]: event.target.value }))}>{['Pending', 'Preparing', 'Delivered', 'Cancelled'].map((status) => <option key={status}>{status}</option>)}</select><button type="button" disabled={updatingOrder === order.id || (orderStatusDraft[order.id] || order.status) === order.status} onClick={() => updateOrderStatus(order.id)}>{updatingOrder === order.id ? 'Updating…' : 'Update status'}</button></div>}</div></article>)}</div>}
        </section>}
      </main>

      <footer className="gv-footer"><div className="gv-footer-bottom gv-section"><span>© 2026 GrandVista Hospitality</span><a href="/">Return home</a><span>Thoughtfully hosted, everywhere.</span></div></footer>
    </div>
  )
}

export default FoodPage