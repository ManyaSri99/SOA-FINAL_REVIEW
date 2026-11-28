import { randomInt, randomUUID } from 'node:crypto'
import express from 'express'

const paymentMethods = new Set(['UPI', 'CARD', 'NET_BANKING', 'CASH_AT_HOTEL'])

function isValidStay(checkIn, checkOut) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn || '') || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut || '')) return false
  const parsedIn = new Date(`${checkIn}T00:00:00.000Z`)
  const parsedOut = new Date(`${checkOut}T00:00:00.000Z`)
  return parsedIn.toISOString().slice(0, 10) === checkIn
    && parsedOut.toISOString().slice(0, 10) === checkOut
    && checkOut > checkIn
}

function getNights(checkIn, checkOut) {
  return Math.round((Date.parse(`${checkOut}T00:00:00.000Z`) - Date.parse(`${checkIn}T00:00:00.000Z`)) / 86400000)
}

function calculateRoomCharges(room, checkIn, checkOut) {
  const holidays = new Set(JSON.parse(room.holiday_dates || '[]'))
  let total = 0
  for (let cursor = new Date(`${checkIn}T00:00:00.000Z`); cursor < new Date(`${checkOut}T00:00:00.000Z`); cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const date = cursor.toISOString().slice(0, 10)
    const weekday = cursor.getUTCDay()
    const seasonal = room.seasonal_price && room.seasonal_start && room.seasonal_end
      && date >= room.seasonal_start && date <= room.seasonal_end
    const rate = holidays.has(date) && room.holiday_price
      ? room.holiday_price
      : (weekday === 0 || weekday === 6) && room.weekend_price
        ? room.weekend_price
        : seasonal
          ? room.seasonal_price
          : room.price_per_night
    total += Number(rate)
  }
  return total
}

function initializePaymentTables(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS payment_checkouts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      room_id TEXT NOT NULL REFERENCES rooms(id),
      room_number TEXT NOT NULL,
      room_type TEXT NOT NULL,
      hotel_name TEXT NOT NULL,
      location TEXT NOT NULL,
      check_in TEXT NOT NULL,
      check_out TEXT NOT NULL,
      nights INTEGER NOT NULL CHECK (nights > 0),
      number_of_guests INTEGER NOT NULL DEFAULT 1,
      room_charges INTEGER NOT NULL,
      food_charges INTEGER NOT NULL DEFAULT 0,
      taxes INTEGER NOT NULL,
      grand_total INTEGER NOT NULL,
      reservation_status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT'
        CHECK (reservation_status IN ('PENDING_PAYMENT', 'CONFIRMED')),
      payment_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (payment_status IN ('PENDING', 'FAILED', 'PAID', 'PAY_AT_HOTEL')),
      payment_method TEXT,
      transaction_id TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS payment_checkouts_user
      ON payment_checkouts (user_id, created_at);

    CREATE TABLE IF NOT EXISTS payment_attempts (
      id TEXT PRIMARY KEY,
      checkout_id TEXT NOT NULL REFERENCES payment_checkouts(id),
      user_id TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('PAID', 'FAILED', 'PAY_AT_HOTEL')),
      amount INTEGER NOT NULL,
      transaction_id TEXT UNIQUE,
      message TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS payment_attempts_checkout
      ON payment_attempts (checkout_id, created_at);
  `)

  const checkoutColumns = new Set(database.pragma('table_info(payment_checkouts)').map((column) => column.name))
  if (!checkoutColumns.has('number_of_guests')) {
    database.exec('ALTER TABLE payment_checkouts ADD COLUMN number_of_guests INTEGER NOT NULL DEFAULT 1')
  }
}

function checkoutView(checkout) {
  return {
    bookingId: checkout.id,
    roomId: checkout.room_id,
    roomNumber: checkout.room_number,
    roomType: checkout.room_type,
    hotelName: checkout.hotel_name,
    location: checkout.location,
    checkIn: checkout.check_in,
    checkOut: checkout.check_out,
    nights: checkout.nights,
    numberOfGuests: checkout.number_of_guests,
    roomCharges: checkout.room_charges,
    foodCharges: checkout.food_charges,
    taxes: checkout.taxes,
    grandTotal: checkout.grand_total,
    reservationStatus: checkout.reservation_status,
    paymentStatus: checkout.payment_status,
    paymentMethod: checkout.payment_method,
    transactionId: checkout.transaction_id,
  }
}

export function createPaymentRouter(database, requireSession) {
  initializePaymentTables(database)
  database.pragma('foreign_keys = ON')
  database.pragma('busy_timeout = 5000')
  const router = express.Router()

  const findRoom = database.prepare("SELECT * FROM rooms WHERE id = ? AND is_active = 1 AND is_available = 1 AND manual_status != 'MAINTENANCE'")
  const findCheckout = database.prepare('SELECT * FROM payment_checkouts WHERE id = ? AND user_id = ?')
  const findCustomerBooking = database.prepare(`
    SELECT b.*, r.room_number, r.room_type, r.hotel_name, r.location, p.grand_total,
      p.room_charges, p.food_charges, p.taxes, p.payment_status, p.payment_method, p.transaction_id
    FROM room_bookings b
    JOIN rooms r ON r.id = b.room_id
    LEFT JOIN payment_checkouts p ON p.id = b.id
    WHERE b.id = ? AND b.user_id = ?
  `)
  const findConflict = database.prepare(`
    SELECT id FROM room_bookings
    WHERE room_id = ? AND status IN ('BOOKED', 'OCCUPIED')
      AND check_in < ? AND check_out > ?
    LIMIT 1
  `)

  router.get('/bookings', requireSession, (request, response) => {
    const bookings = database.prepare(`
      SELECT b.id AS booking_id, b.room_id, b.check_in, b.check_out, b.status AS booking_status,
        b.approval_status, b.created_at, r.room_number, r.room_type, r.hotel_name, r.location,
        p.grand_total, p.room_charges, p.food_charges, p.taxes, p.payment_status, p.payment_method, p.transaction_id
      FROM room_bookings b
      JOIN rooms r ON r.id = b.room_id
      LEFT JOIN payment_checkouts p ON p.id = b.id
      WHERE b.user_id = ?
      ORDER BY b.check_in DESC, b.created_at DESC
      LIMIT 200
    `).all(request.authUser.id)
    return response.json({ bookings })
  })

  router.get('/history', requireSession, (request, response) => {
    const payments = database.prepare(`
      SELECT a.id, a.checkout_id AS booking_id, a.payment_method, a.status,
        a.amount, a.transaction_id, a.message, a.created_at,
        c.hotel_name, c.room_number
      FROM payment_attempts a
      LEFT JOIN payment_checkouts c ON c.id = a.checkout_id
      WHERE a.user_id = ?
      ORDER BY a.created_at DESC
      LIMIT 200
    `).all(request.authUser.id)
    return response.json({ payments })
  })

  router.post('/bookings/:bookingId/cancel', requireSession, (request, response) => {
    const booking = findCustomerBooking.get(request.params.bookingId, request.authUser.id)
    if (!booking) return response.status(404).json({ message: 'Reservation not found.' })
    if (booking.status !== 'BOOKED' || booking.check_in <= new Date().toISOString().slice(0, 10)) {
      return response.status(409).json({ message: 'This reservation is no longer eligible for cancellation.' })
    }

    try {
      const cancelBooking = database.transaction(() => {
        const current = findCustomerBooking.get(booking.id, request.authUser.id)
        if (!current || current.status !== 'BOOKED' || current.check_in <= new Date().toISOString().slice(0, 10)) {
          throw new Error('BOOKING_NOT_CANCELLABLE')
        }
        database.prepare(`
          UPDATE room_bookings SET status = 'CANCELLED', approval_status = 'CANCELLED'
          WHERE id = ? AND user_id = ?
        `).run(current.id, request.authUser.id)
      }).immediate
      cancelBooking()
      return response.json({ bookingId: booking.id, status: 'CANCELLED', message: 'Reservation cancelled.' })
    } catch (error) {
      if (error.message === 'BOOKING_NOT_CANCELLABLE') {
        return response.status(409).json({ message: 'This reservation is no longer eligible for cancellation.' })
      }
      console.error('Reservation could not be cancelled:', error.message)
      return response.status(500).json({ message: 'We could not cancel this reservation. Please try again.' })
    }
  })

  router.post('/checkouts', requireSession, (request, response) => {
    const roomId = String(request.body?.roomId || '')
    const { checkIn, checkOut } = request.body || {}
    const numberOfGuests = Number(request.body?.numberOfGuests || request.body?.guests || 1)
    if (!isValidStay(checkIn, checkOut) || checkIn < new Date().toISOString().slice(0, 10)) {
      return response.status(400).json({ message: 'Choose valid future check-in and check-out dates.' })
    }
    if (!Number.isInteger(numberOfGuests) || numberOfGuests < 1 || numberOfGuests > 20) {
      return response.status(400).json({ message: 'Number of guests must be between 1 and 20.' })
    }

    const room = findRoom.get(roomId)
    if (!room) return response.status(404).json({ message: 'This room could not be found.' })
    if (numberOfGuests > room.max_guests) return response.status(400).json({ message: `This room accommodates up to ${room.max_guests} guests.` })
    if (findConflict.get(room.id, checkOut, checkIn)) {
      return response.status(409).json({ message: 'This room is no longer available for those dates.' })
    }

    const nights = getNights(checkIn, checkOut)
    const roomCharges = calculateRoomCharges(room, checkIn, checkOut)
    const foodCharges = 0
    const taxes = Math.round((roomCharges + foodCharges) * 0.12)
    const checkout = {
      id: `GVB-${randomUUID().toUpperCase()}`,
      user_id: request.authUser.id,
      room_id: room.id,
      room_number: room.room_number,
      room_type: room.room_type,
      hotel_name: room.hotel_name,
      location: room.location,
      check_in: checkIn,
      check_out: checkOut,
      nights,
      number_of_guests: numberOfGuests,
      room_charges: roomCharges,
      food_charges: foodCharges,
      taxes,
      grand_total: roomCharges + foodCharges + taxes,
    }

    database.prepare(`
      INSERT INTO payment_checkouts (
        id, user_id, room_id, room_number, room_type, hotel_name, location,
        check_in, check_out, nights, number_of_guests, room_charges, food_charges, taxes, grand_total
      ) VALUES (
        @id, @user_id, @room_id, @room_number, @room_type, @hotel_name, @location,
        @check_in, @check_out, @nights, @number_of_guests, @room_charges, @food_charges, @taxes, @grand_total
      )
    `).run(checkout)
    return response.status(201).json({ checkout: checkoutView({ ...checkout, reservation_status: 'PENDING_PAYMENT', payment_status: 'PENDING' }) })
  })

  router.get('/checkouts/:bookingId', requireSession, (request, response) => {
    const checkout = findCheckout.get(request.params.bookingId, request.authUser.id)
    if (!checkout) return response.status(404).json({ message: 'Booking checkout not found.' })
    return response.json({ checkout: checkoutView(checkout) })
  })

  router.post('/checkouts/:bookingId/attempts', requireSession, (request, response) => {
    const checkout = findCheckout.get(request.params.bookingId, request.authUser.id)
    if (!checkout) return response.status(404).json({ message: 'Booking checkout not found.' })
    if (checkout.reservation_status === 'CONFIRMED') {
      return response.status(409).json({ message: 'This reservation has already been confirmed.' })
    }

    const paymentMethod = String(request.body?.paymentMethod || '').toUpperCase()
    if (!paymentMethods.has(paymentMethod)) {
      return response.status(400).json({ message: 'Choose UPI, card, net banking, or cash at hotel.' })
    }

    const isCash = paymentMethod === 'CASH_AT_HOTEL'
    const simulationResult = request.body?.simulationResult
    const approved = isCash || (simulationResult === 'failure'
      ? false
      : simulationResult === 'success'
        ? true
        : randomInt(100) >= 15)
    const attemptId = randomUUID()
    const transactionId = isCash ? null : `GVTX-${randomUUID().toUpperCase()}`
    const transactionStatus = isCash ? 'PAY_AT_HOTEL' : approved ? 'PAID' : 'FAILED'
    const failureMessage = approved || isCash ? null : 'Payment could not be authorized. No reservation was confirmed.'

    if (!approved && !isCash) {
      const recordFailedAttempt = database.transaction(() => {
        const current = findCheckout.get(checkout.id, request.authUser.id)
        if (!current || current.reservation_status === 'CONFIRMED') {
          throw new Error('CHECKOUT_ALREADY_CONFIRMED')
        }
        database.prepare(`
          INSERT INTO payment_attempts (id, checkout_id, user_id, payment_method, status, amount, transaction_id, message)
          VALUES (?, ?, ?, ?, 'FAILED', ?, ?, ?)
        `).run(attemptId, checkout.id, request.authUser.id, paymentMethod, checkout.grand_total, transactionId, failureMessage)
        database.prepare(`
          UPDATE payment_checkouts SET payment_status = 'FAILED', payment_method = ?, transaction_id = NULL
          WHERE id = ? AND user_id = ? AND reservation_status = 'PENDING_PAYMENT'
        `).run(paymentMethod, checkout.id, request.authUser.id)
      }).immediate

      try {
        recordFailedAttempt()
      } catch {
        return response.status(409).json({ message: 'This reservation has already been confirmed.' })
      }

      return response.status(402).json({
        success: false,
        message: failureMessage,
        paymentStatus: 'FAILED',
        reservationStatus: 'PENDING_PAYMENT',
        transactionId,
        retryAllowed: true,
      })
    }

    const confirmCheckout = database.transaction(() => {
      const current = findCheckout.get(checkout.id, request.authUser.id)
      if (!current || current.reservation_status === 'CONFIRMED') {
        throw new Error('CHECKOUT_ALREADY_CONFIRMED')
      }
      if (findConflict.get(current.room_id, current.check_out, current.check_in)) {
        throw new Error('ROOM_NOT_AVAILABLE')
      }

      const today = new Date().toISOString().slice(0, 10)
      const roomStatus = current.check_in <= today && current.check_out > today ? 'OCCUPIED' : 'BOOKED'
      database.prepare(`
        INSERT INTO room_bookings (id, room_id, user_id, check_in, check_out, status, approval_status)
        VALUES (?, ?, ?, ?, ?, ?, 'PENDING')
      `).run(checkout.id, current.room_id, request.authUser.id, current.check_in, current.check_out, roomStatus)
      database.prepare(`
        UPDATE payment_checkouts SET reservation_status = 'CONFIRMED', payment_status = ?,
          payment_method = ?, transaction_id = ? WHERE id = ? AND user_id = ?
      `).run(transactionStatus, paymentMethod, transactionId, checkout.id, request.authUser.id)
      database.prepare(`
        INSERT INTO payment_attempts (id, checkout_id, user_id, payment_method, status, amount, transaction_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(attemptId, checkout.id, request.authUser.id, paymentMethod, transactionStatus, current.grand_total, transactionId)

      return { ...current, reservation_status: 'CONFIRMED', payment_status: transactionStatus, payment_method: paymentMethod, transaction_id: transactionId }
    }).immediate

    try {
      const confirmed = confirmCheckout()
      return response.json({
        success: true,
        message: isCash ? 'Reservation confirmed. Payment is due at the hotel.' : 'Payment successful. Your reservation is confirmed.',
        checkout: checkoutView(confirmed),
        transactionId,
      })
    } catch (error) {
      if (error.message === 'ROOM_NOT_AVAILABLE') {
        return response.status(409).json({ message: 'The room was booked before payment completed. No payment was taken.' })
      }
      if (error.message === 'CHECKOUT_ALREADY_CONFIRMED' || error.code === 'SQLITE_CONSTRAINT_TRIGGER') {
        return response.status(409).json({ message: 'This reservation has already been confirmed or the room is no longer available.' })
      }
      console.error('Payment simulation error:', error.message)
      return response.status(500).json({ message: 'Payment could not be completed. Please retry.' })
    }
  })

  return router
}