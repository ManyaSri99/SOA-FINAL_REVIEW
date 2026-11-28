import { randomUUID } from 'node:crypto'
import express from 'express'

const today = () => new Date().toISOString().slice(0, 10)

function parseRoom(room) {
  return {
    id: room.id,
    roomNumber: room.room_number,
    roomType: room.room_type,
    hotelName: room.hotel_name,
    location: room.location,
    pricePerNight: room.price_per_night,
    weekendPrice: room.weekend_price,
    holidayPrice: room.holiday_price,
    holidayDates: JSON.parse(room.holiday_dates || '[]'),
    seasonalPrice: room.seasonal_price,
    seasonalStart: room.seasonal_start,
    seasonalEnd: room.seasonal_end,
    maxGuests: room.max_guests,
    description: room.description,
    facilities: JSON.parse(room.facilities),
    imageId: room.image_id,
    imageUrl: `https://images.unsplash.com/${room.image_id}?auto=format&fit=crop&w=700&q=80`,
    isAvailable: Boolean(room.is_available),
    status: room.manual_status === 'MAINTENANCE' ? 'MAINTENANCE' : room.is_available ? 'AVAILABLE' : 'UNAVAILABLE',
  }
}

function readRoomInput(body, categories) {
  const roomNumber = String(body.roomNumber || '').trim()
  const roomType = String(body.roomType || '').trim()
  const hotelName = String(body.hotelName || '').trim()
  const location = String(body.location || '').trim()
  const pricePerNight = Number(body.pricePerNight)
  const maxGuests = Number(body.maxGuests || 2)
  const description = String(body.description || '').trim()
  const imageId = String(body.imageId || '').trim()
  const facilities = Array.isArray(body.facilities)
    ? body.facilities.map((facility) => String(facility).trim()).filter(Boolean)
    : String(body.facilities || '').split(',').map((facility) => facility.trim()).filter(Boolean)
  const optionalPrice = (value) => value === '' || value == null ? null : Number(value)
  const weekendPrice = optionalPrice(body.weekendPrice)
  const holidayPrice = optionalPrice(body.holidayPrice)
  const seasonalPrice = optionalPrice(body.seasonalPrice)
  const seasonalStart = body.seasonalStart || null
  const seasonalEnd = body.seasonalEnd || null
  const holidayDates = Array.isArray(body.holidayDates)
    ? [...new Set(body.holidayDates.map((date) => String(date).trim()).filter(Boolean))]
    : []
  const validOptionalPrices = [weekendPrice, holidayPrice, seasonalPrice].every((price) => price === null || (Number.isSafeInteger(price) && price > 0))
  const validDate = (date) => date === null || /^\d{4}-\d{2}-\d{2}$/.test(date)

  if (!roomNumber || roomNumber.length > 16) return { error: 'Enter a room number up to 16 characters.' }
  if (!categories.includes(roomType)) return { error: 'Choose a valid room category.' }
  if (!hotelName || hotelName.length > 100) return { error: 'Enter a hotel name up to 100 characters.' }
  if (!location || location.length > 100) return { error: 'Enter a location up to 100 characters.' }
  if (!Number.isSafeInteger(pricePerNight) || pricePerNight < 1 || pricePerNight > 10000000) {
    return { error: 'Enter a valid nightly price.' }
  }
  if (!validOptionalPrices || holidayDates.length > 50 || holidayDates.some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date))
    || !validDate(seasonalStart) || !validDate(seasonalEnd)
    || Boolean(seasonalStart) !== Boolean(seasonalEnd)
    || (seasonalStart && seasonalEnd < seasonalStart)) {
    return { error: 'Enter valid weekend, holiday, and seasonal prices and dates.' }
  }
  if (!Number.isInteger(maxGuests) || maxGuests < 1 || maxGuests > 20) return { error: 'Maximum guests must be between 1 and 20.' }
  if (description.length > 1000) return { error: 'Room description must be under 1000 characters.' }
  if (!imageId || imageId.length > 120 || !/^[a-zA-Z0-9-]+$/.test(imageId)) {
    return { error: 'Enter a valid Unsplash image ID.' }
  }
  if (facilities.length > 12 || facilities.some((facility) => facility.length > 60)) {
    return { error: 'Add up to 12 facilities, each under 60 characters.' }
  }

  return { roomNumber, roomType, hotelName, location, pricePerNight, weekendPrice, holidayPrice, seasonalPrice, seasonalStart, seasonalEnd, holidayDates, maxGuests, description, imageId, facilities }
}

export function createManagerRouter({ database, requireSession, requireRole }) {
  const router = express.Router()
  router.use(requireSession, requireRole('MANAGER'))

  const getRoomCategories = database.prepare('SELECT name FROM room_categories ORDER BY name')
  const getActiveRooms = database.prepare('SELECT * FROM rooms WHERE is_active = 1 ORDER BY room_number')
  const getRoomById = database.prepare('SELECT * FROM rooms WHERE id = ? AND is_active = 1')
  const getActiveReservationCount = database.prepare(`
    SELECT COUNT(*) AS count FROM room_bookings
      WHERE room_id = ? AND status IN ('BOOKED', 'OCCUPIED') AND checked_out_at IS NULL AND check_out > ?
  `)

  router.get('/stats', (_request, response, next) => {
    try {
      const currentDate = today()
      const rooms = getActiveRooms.all()
      const reservations = database.prepare(`
        SELECT room_id, status, check_in, check_out, checked_out_at FROM room_bookings
        WHERE status IN ('BOOKED', 'OCCUPIED') AND checked_out_at IS NULL AND check_out > ?
      `).all(currentDate)
      const roomsWithReservations = new Map()
      for (const reservation of reservations) {
        const entries = roomsWithReservations.get(reservation.room_id) || []
        entries.push(reservation)
        roomsWithReservations.set(reservation.room_id, entries)
      }

      let availableRooms = 0
      let bookedRooms = 0
      let occupiedRooms = 0
      let unavailableRooms = 0
      let maintenanceRooms = 0
      for (const room of rooms) {
        const activeReservations = roomsWithReservations.get(room.id) || []
        if (activeReservations.some((booking) => booking.status === 'OCCUPIED'
          || (booking.check_in <= currentDate && booking.check_out > currentDate))) {
          occupiedRooms += 1
        } else if (activeReservations.length) {
          bookedRooms += 1
        } else if (room.manual_status === 'MAINTENANCE') {
          maintenanceRooms += 1
        } else if (!room.is_available) {
          unavailableRooms += 1
        } else {
          availableRooms += 1
        }
      }

      const totalBookings = database.prepare('SELECT COUNT(*) AS count FROM room_bookings').get().count
      const totalRevenue = database.prepare(`
        SELECT COALESCE(SUM(grand_total), 0) AS total
        FROM payment_checkouts WHERE payment_status = 'PAID'
      `).get().total
      const totalHotels = database.prepare('SELECT COUNT(DISTINCT hotel_name) AS count FROM rooms WHERE is_active = 1').get().count
      const monthlyRevenue = database.prepare(`
        SELECT strftime('%Y-%m', created_at) AS month,
          SUM(grand_total) AS revenue, COUNT(*) AS bookings
        FROM payment_checkouts WHERE payment_status = 'PAID'
        GROUP BY strftime('%Y-%m', created_at)
        ORDER BY month DESC LIMIT 6
      `).all().reverse().map((entry) => ({
        month: entry.month,
        revenue: Number(entry.revenue),
        bookings: entry.bookings,
      }))

      const occupancyPercentage = rooms.length ? Math.round((occupiedRooms / rooms.length) * 100) : 0
      const monthlyBookings = database.prepare(`
        SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS bookings
        FROM room_bookings WHERE status != 'CANCELLED'
        GROUP BY strftime('%Y-%m', created_at)
        ORDER BY month DESC LIMIT 6
      `).all().reverse().map((entry) => ({ month: entry.month, bookings: entry.bookings }))
      const popularRoomTypes = database.prepare(`
        SELECT r.room_type AS roomType, COUNT(*) AS bookings
        FROM room_bookings b JOIN rooms r ON r.id = b.room_id
        WHERE b.status != 'CANCELLED'
        GROUP BY r.room_type ORDER BY bookings DESC LIMIT 5
      `).all()

      return response.json({
        rooms: { total: rooms.length, available: availableRooms, booked: bookedRooms, occupied: occupiedRooms, unavailable: unavailableRooms, maintenance: maintenanceRooms },
        totalHotels,
        occupancyPercentage,
        totalBookings,
        totalRevenue: Number(totalRevenue),
        pendingApproval: database.prepare("SELECT COUNT(*) AS count FROM room_bookings WHERE approval_status = 'PENDING' AND status != 'CANCELLED'").get().count,
        monthlyRevenue,
        monthlyBookings,
        popularRoomTypes,
        categories: getRoomCategories.all().map((row) => row.name),
      })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/rooms', (_request, response, next) => {
    try {
      const rooms = database.prepare('SELECT * FROM rooms WHERE is_active = 1 ORDER BY room_number').all()
      return response.json({ rooms: rooms.map(parseRoom), categories: getRoomCategories.all().map((row) => row.name) })
    } catch (error) {
      return next(error)
    }
  })

  router.post('/rooms', (request, response, next) => {
    try {
      const categories = getRoomCategories.all().map((row) => row.name)
      const room = readRoomInput(request.body || {}, categories)
      if (room.error) return response.status(400).json({ message: room.error })
      const id = randomUUID()
      database.prepare(`
        INSERT INTO rooms (id, room_number, room_type, hotel_name, location, price_per_night, weekend_price, holiday_price, holiday_dates,
          seasonal_price, seasonal_start, seasonal_end, facilities, image_id, max_guests, description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, room.roomNumber, room.roomType, room.hotelName, room.location,
        room.pricePerNight, room.weekendPrice, room.holidayPrice, JSON.stringify(room.holidayDates),
        room.seasonalPrice, room.seasonalStart, room.seasonalEnd,
        JSON.stringify(room.facilities), room.imageId, room.maxGuests, room.description)
      return response.status(201).json({ room: parseRoom(getRoomById.get(id)) })
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return response.status(409).json({ message: 'That room number is already in use.' })
      }
      return next(error)
    }
  })

  router.patch('/rooms/:roomId', (request, response, next) => {
    try {
      if (!getRoomById.get(request.params.roomId)) return response.status(404).json({ message: 'Room not found.' })
      const room = readRoomInput(request.body || {}, getRoomCategories.all().map((row) => row.name))
      if (room.error) return response.status(400).json({ message: room.error })
      database.prepare(`
        UPDATE rooms SET room_number = ?, room_type = ?, hotel_name = ?, location = ?,
          price_per_night = ?, weekend_price = ?, holiday_price = ?, holiday_dates = ?,
          seasonal_price = ?, seasonal_start = ?, seasonal_end = ?, facilities = ?, image_id = ?, max_guests = ?, description = ? WHERE id = ? AND is_active = 1
      `).run(room.roomNumber, room.roomType, room.hotelName, room.location,
        room.pricePerNight, room.weekendPrice, room.holidayPrice, JSON.stringify(room.holidayDates),
        room.seasonalPrice, room.seasonalStart, room.seasonalEnd,
        JSON.stringify(room.facilities), room.imageId, room.maxGuests, room.description, request.params.roomId)
      return response.json({ room: parseRoom(getRoomById.get(request.params.roomId)) })
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return response.status(409).json({ message: 'That room number is already in use.' })
      }
      return next(error)
    }
  })

  router.patch('/rooms/:roomId/availability', (request, response, next) => {
    try {
      const room = getRoomById.get(request.params.roomId)
      if (!room) return response.status(404).json({ message: 'Room not found.' })
      const requestedStatus = String(request.body?.status || '').toUpperCase()
      const validStatus = ['AVAILABLE', 'UNAVAILABLE', 'MAINTENANCE'].includes(requestedStatus)
      if (!validStatus && typeof request.body?.isAvailable !== 'boolean') {
        return response.status(400).json({ message: 'Choose AVAILABLE, UNAVAILABLE, or MAINTENANCE.' })
      }
      const isAvailable = validStatus ? requestedStatus === 'AVAILABLE' : request.body.isAvailable
      if (!isAvailable && getActiveReservationCount.get(room.id, today()).count > 0) {
        return response.status(409).json({ message: 'This room has an active booking and cannot be taken offline.' })
      }
      const manualStatus = requestedStatus === 'MAINTENANCE' ? 'MAINTENANCE' : 'AVAILABLE'
      database.prepare('UPDATE rooms SET is_available = ?, manual_status = ? WHERE id = ?').run(Number(isAvailable), manualStatus, room.id)
      return response.json({ isAvailable: Boolean(isAvailable), status: requestedStatus || (isAvailable ? 'AVAILABLE' : 'UNAVAILABLE') })
    } catch (error) {
      return next(error)
    }
  })

  router.patch('/rooms/:roomId/pricing', (request, response, next) => {
    const room = getRoomById.get(request.params.roomId)
    if (!room) return response.status(404).json({ message: 'Room not found.' })
    const basePrice = Number(request.body?.basePrice)
    const weekendPrice = request.body?.weekendPrice === '' || request.body?.weekendPrice == null ? null : Number(request.body.weekendPrice)
    const holidayPrice = request.body?.holidayPrice === '' || request.body?.holidayPrice == null ? null : Number(request.body.holidayPrice)
    const seasonalPrice = request.body?.seasonalPrice === '' || request.body?.seasonalPrice == null ? null : Number(request.body.seasonalPrice)
    const seasonalStart = request.body?.seasonalStart || null
    const seasonalEnd = request.body?.seasonalEnd || null
    const holidayDates = Array.isArray(request.body?.holidayDates) ? request.body.holidayDates : []
    const validOptionalPrices = [weekendPrice, holidayPrice, seasonalPrice].every((price) => price === null || (Number.isSafeInteger(price) && price > 0))
    const validDate = (date) => date === null || /^\d{4}-\d{2}-\d{2}$/.test(date)
    if (!Number.isSafeInteger(basePrice) || basePrice < 1 || !validOptionalPrices
      || holidayDates.length > 50 || holidayDates.some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date))
      || !validDate(seasonalStart) || !validDate(seasonalEnd)
      || Boolean(seasonalStart) !== Boolean(seasonalEnd)
      || (seasonalStart && seasonalEnd < seasonalStart)) {
      return response.status(400).json({ message: 'Enter valid base, weekend, holiday, and seasonal prices and dates.' })
    }
    try {
      database.prepare(`
        UPDATE rooms SET price_per_night = ?, weekend_price = ?, holiday_price = ?, holiday_dates = ?,
          seasonal_price = ?, seasonal_start = ?, seasonal_end = ? WHERE id = ?
      `).run(basePrice, weekendPrice, holidayPrice, JSON.stringify([...new Set(holidayDates)]), seasonalPrice, seasonalStart, seasonalEnd, room.id)
      return response.json({ room: parseRoom(getRoomById.get(room.id)) })
    } catch (error) {
      return next(error)
    }
  })

  router.delete('/rooms/:roomId', (request, response, next) => {
    try {
      const room = getRoomById.get(request.params.roomId)
      if (!room) return response.status(404).json({ message: 'Room not found.' })
      if (getActiveReservationCount.get(room.id, today()).count > 0) {
        return response.status(409).json({ message: 'This room has an active booking and cannot be removed.' })
      }
      database.prepare('UPDATE rooms SET is_active = 0, is_available = 0 WHERE id = ?').run(room.id)
      return response.json({ message: `Room ${room.room_number} was removed from inventory.` })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/categories', (_request, response) => {
    response.json({ categories: getRoomCategories.all().map((row) => row.name) })
  })

  router.post('/categories', (request, response, next) => {
    const name = String(request.body?.name || '').trim()
    if (name.length < 2 || name.length > 40) {
      return response.status(400).json({ message: 'Enter a room category between 2 and 40 characters.' })
    }
    try {
      database.prepare('INSERT INTO room_categories (name) VALUES (?)').run(name)
      return response.status(201).json({ name })
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY' || error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return response.status(409).json({ message: 'That room category already exists.' })
      }
      return next(error)
    }
  })

  router.delete('/categories/:name', (request, response, next) => {
    try {
      const roomsUsingCategory = database.prepare(`
        SELECT COUNT(*) AS count FROM rooms WHERE room_type = ? AND is_active = 1
      `).get(request.params.name).count
      if (roomsUsingCategory > 0) {
        return response.status(409).json({ message: 'Move or remove rooms in this category before deleting it.' })
      }
      const result = database.prepare('DELETE FROM room_categories WHERE name = ?').run(request.params.name)
      if (!result.changes) return response.status(404).json({ message: 'Room category not found.' })
      return response.json({ message: 'Room category removed.' })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/customers', (_request, response, next) => {
    try {
      const customers = database.prepare(`
        SELECT u.id, u.full_name AS fullName, u.email, u.phone_number AS phoneNumber,
          COUNT(b.id) AS totalReservations,
          SUM(CASE WHEN b.status != 'CANCELLED' AND b.check_in >= ? THEN 1 ELSE 0 END) AS upcomingReservations
        FROM users u
        LEFT JOIN room_bookings b ON b.user_id = u.id
        WHERE u.role = 'CUSTOMER'
        GROUP BY u.id
        ORDER BY u.full_name
        LIMIT 500
      `).all(today())
      return response.json({ customers })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/customers/:customerId/bookings', (request, response, next) => {
    try {
      const bookings = database.prepare(`
        SELECT b.id AS bookingId, b.check_in AS checkIn, b.check_out AS checkOut,
          b.status AS bookingStatus, b.approval_status AS approvalStatus,
          r.hotel_name AS hotelName, r.room_number AS roomNumber, r.room_type AS roomType,
          p.payment_status AS paymentStatus, p.grand_total AS totalAmount
        FROM room_bookings b
        JOIN rooms r ON r.id = b.room_id
        LEFT JOIN payment_checkouts p ON p.id = b.id
        WHERE b.user_id = ? ORDER BY b.created_at DESC
      `).all(request.params.customerId)
      return response.json({ bookings })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/bookings', (request, response, next) => {
    const search = String(request.query.search || '').trim()
    const status = String(request.query.status || '').toUpperCase()
    const from = String(request.query.from || '')
    const to = String(request.query.to || '')
    const allowedStatuses = new Set(['PENDING', 'APPROVED', 'BOOKED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED', ''])
    if (!allowedStatuses.has(status)) return response.status(400).json({ message: 'Choose a valid booking status.' })
    if ((from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) || (to && !/^\d{4}-\d{2}-\d{2}$/.test(to))) {
      return response.status(400).json({ message: 'Choose valid booking date filters.' })
    }
    try {
      const bookings = database.prepare(`
        SELECT b.id AS booking_id, b.room_id, r.room_number, b.check_in, b.check_out,
          b.status AS booking_status, b.approval_status, b.number_of_guests,
          b.checked_in_at, b.checked_out_at, b.created_at,
          r.room_type, r.hotel_name,
          u.full_name AS customer_name, u.email AS customer_email, u.phone_number AS customer_phone,
          p.payment_status, p.payment_method, p.transaction_id, p.grand_total,
          CASE WHEN b.checked_out_at IS NOT NULL THEN 'CHECKED_OUT'
            WHEN b.checked_in_at IS NOT NULL THEN 'CHECKED_IN'
            ELSE b.approval_status END AS display_status
        FROM room_bookings b
        JOIN rooms r ON r.id = b.room_id
        JOIN users u ON u.id = b.user_id
        LEFT JOIN payment_checkouts p ON p.id = b.id
        WHERE (? = '' OR b.id LIKE ? OR r.room_number LIKE ? OR u.email LIKE ?)
          AND (? = '' OR b.approval_status = ? OR b.status = ? OR (b.checked_in_at IS NOT NULL AND ? = 'CHECKED_IN') OR (b.checked_out_at IS NOT NULL AND ? = 'CHECKED_OUT'))
          AND (? = '' OR b.check_out >= ?)
          AND (? = '' OR b.check_in <= ?)
        ORDER BY b.created_at DESC
        LIMIT 300
      `).all(search, `%${search}%`, `%${search}%`, `%${search}%`, status, status, status, status, status, from, from, to, to)
      return response.json({ bookings })
    } catch (error) {
      return next(error)
    }
  })

  router.patch('/bookings/:bookingId', (request, response, next) => {
    const action = request.body?.action
    if (!['approve', 'cancel', 'checkin', 'checkout'].includes(action)) {
      return response.status(400).json({ message: 'Choose approve, cancel, checkin, or checkout.' })
    }
    try {
      const booking = database.prepare(`
        SELECT b.*, p.payment_status FROM room_bookings b
        LEFT JOIN payment_checkouts p ON p.id = b.id WHERE b.id = ?
      `).get(request.params.bookingId)
      if (!booking) return response.status(404).json({ message: 'Booking not found.' })
      if (booking.status === 'CANCELLED' || booking.approval_status === 'CANCELLED' || booking.checked_out_at) {
        return response.status(409).json({ message: 'This booking has already been cancelled.' })
      }
      if (action === 'approve') {
        if (booking.approval_status !== 'PENDING') {
          return response.status(409).json({ message: 'This booking is not awaiting approval.' })
        }
        if (!['PAID', 'PAY_AT_HOTEL'].includes(booking.payment_status)) {
          return response.status(409).json({ message: 'Only paid or pay-at-hotel reservations can be approved.' })
        }
        database.prepare("UPDATE room_bookings SET approval_status = 'APPROVED' WHERE id = ?").run(booking.id)
        return response.json({ bookingId: booking.id, approvalStatus: 'APPROVED' })
      }
      if (action === 'cancel') {
        if (booking.check_in <= today() || booking.checked_in_at) {
          return response.status(409).json({ message: 'Only future stays can be cancelled from this dashboard.' })
        }
        database.prepare("UPDATE room_bookings SET status = 'CANCELLED', approval_status = 'CANCELLED' WHERE id = ?").run(booking.id)
        return response.json({ bookingId: booking.id, bookingStatus: 'CANCELLED', approvalStatus: 'CANCELLED' })
      }
      if (booking.approval_status !== 'APPROVED') {
        return response.status(409).json({ message: 'Approve the reservation before checking in.' })
      }
      if (action === 'checkin') {
        if (booking.checked_in_at || booking.check_in > today() || booking.check_out <= today()) {
          return response.status(409).json({ message: 'This reservation is not eligible for check-in today.' })
        }
        database.prepare("UPDATE room_bookings SET status = 'OCCUPIED', checked_in_at = CURRENT_TIMESTAMP WHERE id = ?").run(booking.id)
        return response.json({ bookingId: booking.id, bookingStatus: 'CHECKED_IN' })
      }
      if (!booking.checked_in_at || booking.checked_out_at) {
        return response.status(409).json({ message: 'Only a checked-in guest can be checked out.' })
      }
      database.prepare('UPDATE room_bookings SET checked_out_at = CURRENT_TIMESTAMP WHERE id = ?').run(booking.id)
      return response.json({ bookingId: booking.id, bookingStatus: 'CHECKED_OUT' })
    } catch (error) {
      return next(error)
    }
  })

  router.get('/transactions', (request, response, next) => {
    const filter = String(request.query.status || '').toUpperCase()
    if (filter && !['PAID', 'FAILED', 'PAY_AT_HOTEL'].includes(filter)) {
      return response.status(400).json({ message: 'Choose PAID, FAILED, or PAY_AT_HOTEL.' })
    }
    try {
      const transactions = database.prepare(`
        SELECT a.id, a.checkout_id AS booking_id, a.payment_method, a.status,
          a.amount, a.transaction_id, a.message, a.created_at,
          u.full_name AS customer_name, u.email AS customer_email
        FROM payment_attempts a
        LEFT JOIN users u ON u.id = a.user_id
        WHERE (? = '' OR a.status = ?)
        ORDER BY a.created_at DESC
        LIMIT 500
      `).all(filter, filter)
      const totals = database.prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END), 0) AS successful,
          COALESCE(SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END), 0) AS failed,
          COALESCE(SUM(CASE WHEN status = 'PAY_AT_HOTEL' THEN 1 ELSE 0 END), 0) AS pay_at_hotel,
          COALESCE(SUM(CASE WHEN status = 'PAID' THEN amount ELSE 0 END), 0) AS revenue
        FROM payment_attempts
      `).get()
      return response.json({ transactions, totals: { successful: totals.successful, failed: totals.failed, payAtHotel: totals.pay_at_hotel, revenue: totals.revenue } })
    } catch (error) {
      return next(error)
    }
  })

  return router
}