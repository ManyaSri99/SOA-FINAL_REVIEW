import { useEffect, useState } from 'react'
import { paymentService } from './paymentService.js'
import './PaymentPage.css'

const methods = [
  { id: 'UPI', label: 'UPI', note: 'Pay using a UPI app' },
  { id: 'CARD', label: 'Debit / Credit Card', note: 'Visa, Mastercard, RuPay' },
  { id: 'NET_BANKING', label: 'Net Banking', note: 'Pay through your bank' },
  { id: 'CASH_AT_HOTEL', label: 'Cash at Hotel', note: 'Settle when you arrive' },
]

const money = (amount) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
}).format(amount || 0)

function displayDate(date) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  })
}

function PaymentPage({ bookingId }) {
  const [checkout, setCheckout] = useState(null)
  const [loading, setLoading] = useState(true)
  const [paymentMethod, setPaymentMethod] = useState('UPI')
  const [simulationResult, setSimulationResult] = useState('success')
  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [upiId, setUpiId] = useState('')
  const [bank, setBank] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [authRequired, setAuthRequired] = useState(false)

  useEffect(() => {
    let active = true
    paymentService.checkout(bookingId)
      .then((result) => { if (active) setCheckout(result.checkout) })
      .catch((loadError) => {
        if (!active) return
        setError(loadError.message)
        setAuthRequired(loadError.status === 401)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [bookingId])

  const isConfirmed = checkout?.reservationStatus === 'CONFIRMED'

  function validatePaymentDetails() {
    if (paymentMethod === 'CARD') {
      const digits = cardNumber.replace(/\D/g, '')
      if (digits.length < 13 || digits.length > 19) return 'Enter a valid card number.'
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) return 'Enter the card expiry as MM/YY.'
      const [month, year] = cardExpiry.split('/').map(Number)
      const expiry = new Date(2000 + year, month, 0, 23, 59, 59)
      if (month < 1 || month > 12 || expiry < new Date()) return 'This card has expired.'
      if (!/^\d{3,4}$/.test(cardCvv)) return 'Enter a valid security code.'
    }
    if (paymentMethod === 'UPI' && !/^[\w.-]{2,256}@[\w.-]{2,64}$/.test(upiId.trim())) {
      return 'Enter a valid UPI ID, for example name@bank.'
    }
    if (paymentMethod === 'NET_BANKING' && !bank) return 'Select your bank to continue.'
    return ''
  }

  async function submitPayment(event) {
    event.preventDefault()
    if (!checkout || isConfirmed) return
    const validationError = validatePaymentDetails()
    if (validationError) {
      setError(validationError)
      return
    }

    setSubmitting(true)
    setError('')
    try {
      const result = await paymentService.attempt(bookingId, paymentMethod, simulationResult)
      setCheckout(result.checkout)
    } catch (paymentError) {
      if (paymentError.status === 402) {
        setCheckout((current) => ({
          ...current,
          paymentStatus: 'FAILED',
          reservationStatus: 'PENDING_PAYMENT',
          paymentMethod,
          transactionId: null,
        }))
      }
      setError(paymentError.message)
      setAuthRequired(paymentError.status === 401)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="grandvista payment-page">
      <header className="gv-header"><a className="gv-brand" href="/" aria-label="GrandVista home"><span className="gv-monogram">G</span><span>GRANDVISTA<small>HOSPITALITY</small></span></a><nav className="gv-nav" aria-label="Main navigation"><a href="/">Home</a><a href="/rooms">Hotels</a><a href="/destinations">Destinations</a><a href="/food">Food</a><a href="/dashboard/customer">My Bookings</a></nav><div className="gv-account"><a href="/login">Login</a><a className="gv-register" href="/register">Register</a></div></header>

      <main className="payment-shell">
        <div className="payment-breadcrumb"><a href="/rooms">Rooms</a><span> / </span><span>Secure checkout</span></div>
        <div className="payment-heading"><div><p className="gv-eyebrow">A considered stay starts here</p><h1>{isConfirmed ? 'Your stay is confirmed.' : 'Complete your booking.'}</h1></div><span className="secure-label"><i /> SECURE CHECKOUT</span></div>

        {loading && <div className="payment-message" role="status">Loading your booking details…</div>}
        {!loading && !checkout && <div className="payment-message payment-error" role="alert">{error || 'Booking details could not be found.'}{authRequired && <a href="/login">Sign in to continue</a>}<a href="/rooms">Return to rooms</a></div>}

        {!loading && checkout && <div className="payment-grid">
          <section className="payment-main">
            {isConfirmed ? <div className="confirmation-panel" role="status">
              <span className="confirmation-check">✓</span><p className="gv-eyebrow">GRANDVISTA HOSPITALITY</p><h2>{checkout.paymentStatus === 'PAY_AT_HOTEL' ? 'Reservation confirmed.' : 'Payment successful.'}</h2><p>{checkout.paymentStatus === 'PAY_AT_HOTEL' ? 'Your room is reserved. Payment is due at the hotel.' : 'Your reservation is confirmed. We look forward to welcoming you.'}</p>
              <div className="confirmation-details"><span>BOOKING ID<strong>{checkout.bookingId}</strong></span>{checkout.transactionId && <span>TRANSACTION ID<strong>{checkout.transactionId}</strong></span>}<span>PAYMENT STATUS<strong>{checkout.paymentStatus === 'PAY_AT_HOTEL' ? 'PAY AT HOTEL' : 'PAID'}</strong></span><span>RESERVATION<strong>CONFIRMED</strong></span></div>
              <a className="payment-home-link" href="/dashboard/customer">View my bookings <span>→</span></a>
            </div> : <>
              <section className="payment-section"><div className="payment-section-heading"><span>01</span><div><h2>Payment method</h2><p>Choose how you’d like to settle your stay.</p></div></div>
                <form id="payment-form" onSubmit={submitPayment}>
                  <div className="payment-methods" role="radiogroup" aria-label="Payment method">{methods.map((method) => <button type="button" role="radio" aria-checked={paymentMethod === method.id} className={paymentMethod === method.id ? 'selected' : ''} key={method.id} onClick={() => { setPaymentMethod(method.id); setError('') }}><span className="payment-radio" /><span><strong>{method.label}</strong><small>{method.note}</small></span></button>)}</div>

                  {paymentMethod === 'CARD' && <div className="payment-detail-fields"><label>Card number<input autoComplete="cc-number" inputMode="numeric" maxLength={23} placeholder="1234  5678  9012  3456" value={cardNumber} onChange={(event) => setCardNumber(event.target.value)} /></label><div><label>Expiry date<input autoComplete="cc-exp" inputMode="numeric" maxLength={5} placeholder="MM/YY" value={cardExpiry} onChange={(event) => setCardExpiry(event.target.value)} /></label><label>Security code<input autoComplete="cc-csc" inputMode="numeric" maxLength={4} placeholder="CVV" value={cardCvv} onChange={(event) => setCardCvv(event.target.value)} /></label></div><p>Simulation only. Card details stay in this page and are never sent to or saved by GrandVista.</p></div>}
                  {paymentMethod === 'UPI' && <div className="payment-detail-fields"><label>UPI ID<input autoComplete="off" placeholder="name@bank" value={upiId} onChange={(event) => setUpiId(event.target.value)} /></label></div>}
                  {paymentMethod === 'NET_BANKING' && <div className="payment-detail-fields"><label>Select bank<select value={bank} onChange={(event) => setBank(event.target.value)}><option value="">Choose your bank</option><option>State Bank of India</option><option>HDFC Bank</option><option>ICICI Bank</option><option>Axis Bank</option><option>Kotak Mahindra Bank</option></select></label></div>}
                  {paymentMethod !== 'CASH_AT_HOTEL' && <div className="simulation-control"><label htmlFor="payment-outcome">SIMULATE PAYMENT RESULT</label><select id="payment-outcome" value={simulationResult} onChange={(event) => setSimulationResult(event.target.value)}><option value="success">Successful payment</option><option value="failure">Failed payment</option></select><small>Test the success and retry flows. No payment is processed.</small></div>}
                </form>
              </section>
              <section className="payment-section reservation-summary-section"><div className="payment-section-heading"><span>02</span><div><h2>Reservation summary</h2><p>Review your room and stay details.</p></div></div><div className="payment-booking-meta"><span>BOOKING ID<strong>{checkout.bookingId}</strong></span><span>RESERVATION STATUS<strong className={checkout.reservationStatus.toLowerCase()}>{checkout.reservationStatus.replaceAll('_', ' ')}</strong></span>{checkout.paymentStatus === 'FAILED' && <span>LAST PAYMENT<strong className="failed-status">FAILED · RETRY AVAILABLE</strong></span>}</div></section>
            </>}
          </section>

          <aside className="payment-aside">
            <div className="payment-stay-card"><p className="gv-eyebrow">YOUR GRANDVISTA STAY</p><h2>{checkout.hotelName}</h2><p>{checkout.roomType} · Room {checkout.roomNumber}</p><p>{checkout.location}</p><div className="payment-date-row"><span>CHECK-IN<strong>{displayDate(checkout.checkIn)}</strong></span><span>CHECK-OUT<strong>{displayDate(checkout.checkOut)}</strong></span></div><div className="payment-night-count">{checkout.nights} {checkout.nights === 1 ? 'night' : 'nights'}</div></div>
            <div className="payment-total-card"><h2>Price details</h2><div><span>Room charges · {checkout.nights} {checkout.nights === 1 ? 'night' : 'nights'}</span><strong>{money(checkout.roomCharges)}</strong></div><div><span>Food charges</span><strong>{money(checkout.foodCharges)}</strong></div><div><span>Taxes · 12%</span><strong>{money(checkout.taxes)}</strong></div><div className="grand-total"><span>Grand total</span><strong>{money(checkout.grandTotal)}</strong></div><p>Currency: Indian Rupee (INR)</p>
              {!isConfirmed && <><button className="payment-submit" type="submit" form="payment-form" disabled={submitting}>{submitting ? 'Processing…' : checkout.paymentStatus === 'FAILED' ? 'Retry payment' : paymentMethod === 'CASH_AT_HOTEL' ? 'Confirm reservation' : 'Pay securely'}<span aria-hidden="true">→</span></button>{error && <div className="payment-error" role="alert">{error}{authRequired && <> <a href="/login">Sign in</a></>}</div>}<p className="simulation-footnote">This is a payment simulation; no real charge will be made.</p></>}
              {isConfirmed && <div className="payment-confirmed-label">✓ RESERVATION CONFIRMED</div>}
            </div>
            <div className="payment-security-note"><span>◈</span><p>Your reservation is confirmed only after successful payment. Card number and CVV are not stored.</p></div>
          </aside>
        </div>}
      </main>
      <footer className="gv-footer"><div className="gv-footer-bottom gv-section"><span>© 2026 GrandVista Hospitality</span><a href="/">Return home</a><span>Thoughtfully hosted, everywhere.</span></div></footer>
    </div>
  )
}

export default PaymentPage