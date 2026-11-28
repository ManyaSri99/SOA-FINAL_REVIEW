import express from 'express'

const defaultRoomCategories = ['Single Room', 'Double Room', 'Deluxe Room', 'Family Room', 'Luxury Suite']

const inventory = [
  ['single-london', '101', 'Single Room', 'GrandVista London', 'London, United Kingdom', 119, ['Queen bed', 'Wi-Fi', 'Air conditioning'], 'photo-1611892440504-42a792e24d32'],
  ['single-paris', '102', 'Single Room', 'GrandVista Paris', 'Paris, France', 145, ['Queen bed', 'Wi-Fi', 'City view'], 'photo-1616594039964-ae9021a400a0'],
  ['double-london', '201', 'Double Room', 'GrandVista London', 'London, United Kingdom', 185, ['King bed', 'Wi-Fi', 'Rain shower'], 'photo-1618221195710-dd6b41faaea6'],
  ['double-paris', '202', 'Double Room', 'GrandVista Paris', 'Paris, France', 205, ['King bed', 'Wi-Fi', 'Lounge area'], 'photo-1616486338812-3dadae4b4ace'],
  ['deluxe-rome', '301', 'Deluxe Room', 'GrandVista Roma', 'Rome, Italy', 270, ['King bed', 'Marble bath', 'Room service'], 'photo-1600607687939-ce8a6c25118c'],
  ['deluxe-kyoto', '302', 'Deluxe Room', 'GrandVista Kyoto', 'Kyoto, Japan', 255, ['King bed', 'Garden view', 'Deep soaking tub'], 'photo-1615874959474-d609969a20ed'],
  ['family-london', '401', 'Family Room', 'GrandVista London', 'London, United Kingdom', 325, ['Two bedrooms', 'Sofa bed', 'Connecting rooms'], 'photo-1600210492486-724fe5c67fb0'],
  ['family-paris', '402', 'Family Room', 'GrandVista Paris', 'Paris, France', 345, ['Two bedrooms', 'Bath and shower', 'Breakfast included'], 'photo-1600607687920-4e2a09cf159d'],
  ['suite-rome', '501', 'Luxury Suite', 'GrandVista Roma', 'Rome, Italy', 520, ['Separate salon', 'Butler service', 'Private terrace'], 'photo-1616486029423-aaa4789e8c9a'],
  ['suite-kyoto', '502', 'Luxury Suite', 'GrandVista Kyoto', 'Kyoto, Japan', 490, ['Private onsen', 'Garden view', 'Personal concierge'], 'photo-1600210492493-0946911123ea'],
]

if (new Set(inventory.map((room) => room[7])).size !== inventory.length) {
  throw new Error('Every room in the seeded inventory must have a unique image.')
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value
}

function validateStay(checkIn, checkOut) {
  return isValidDate(checkIn) && isValidDate(checkOut) && checkOut > checkIn
}

function initializeRoomTables(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      room_number TEXT NOT NULL UNIQUE,
      room_type TEXT NOT NULL,
      hotel_name TEXT NOT NULL,
      location TEXT NOT NULL,
      price_per_night INTEGER NOT NULL CHECK (price_per_night > 0),
      facilities TEXT NOT NULL,
      image_id TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
      manual_status TEXT NOT NULL DEFAULT 'AVAILABLE'
        CHECK (manual_status IN ('AVAILABLE', 'MAINTENANCE')),
      description TEXT NOT NULL DEFAULT '',
      max_guests INTEGER NOT NULL DEFAULT 2 CHECK (max_guests BETWEEN 1 AND 20),
      weekend_price INTEGER,
      holiday_price INTEGER,
      holiday_dates TEXT NOT NULL DEFAULT '[]',
      seasonal_price INTEGER,
      seasonal_start TEXT,
      seasonal_end TEXT
    );

    CREATE TABLE IF NOT EXISTS room_categories (
      name TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS room_bookings (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      check_in TEXT NOT NULL,
      check_out TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('BOOKED', 'OCCUPIED', 'CANCELLED')),
      approval_status TEXT NOT NULL DEFAULT 'APPROVED'
        CHECK (approval_status IN ('PENDING', 'APPROVED', 'CANCELLED')),
      number_of_guests INTEGER NOT NULL DEFAULT 1 CHECK (number_of_guests BETWEEN 1 AND 20),
      checked_in_at TEXT,
      checked_out_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CHECK (check_out > check_in)
    );

    CREATE INDEX IF NOT EXISTS room_bookings_dates
      ON room_bookings (room_id, check_in, check_out, status);

    CREATE TRIGGER IF NOT EXISTS prevent_room_booking_overlap
    BEFORE INSERT ON room_bookings
    WHEN NEW.status IN ('BOOKED', 'OCCUPIED')
      AND EXISTS (
        SELECT 1 FROM room_bookings
        WHERE room_id = NEW.room_id
          AND status IN ('BOOKED', 'OCCUPIED')
          AND check_in < NEW.check_out
          AND check_out > NEW.check_in
      )
    BEGIN
      SELECT RAISE(ABORT, 'ROOM_NOT_AVAILABLE');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_room_booking_update_overlap
    BEFORE UPDATE OF room_id, check_in, check_out, status ON room_bookings
    WHEN NEW.status IN ('BOOKED', 'OCCUPIED')
      AND EXISTS (
        SELECT 1 FROM room_bookings
        WHERE room_id = NEW.room_id
          AND id <> NEW.id
          AND status IN ('BOOKED', 'OCCUPIED')
          AND check_in < NEW.check_out
          AND check_out > NEW.check_in
      )
    BEGIN
      SELECT RAISE(ABORT, 'ROOM_NOT_AVAILABLE');
    END;
  `)

  const roomColumns = new Set(database.pragma('table_info(rooms)').map((column) => column.name))
  if (!roomColumns.has('is_active')) {
    database.exec('ALTER TABLE rooms ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))')
  }
  if (!roomColumns.has('is_available')) {
    database.exec('ALTER TABLE rooms ADD COLUMN is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1))')
  }
  const roomMigrations = [
    ['manual_status', "TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (manual_status IN ('AVAILABLE', 'MAINTENANCE'))"],
    ['description', "TEXT NOT NULL DEFAULT ''"],
    ['max_guests', 'INTEGER NOT NULL DEFAULT 2 CHECK (max_guests BETWEEN 1 AND 20)'],
    ['weekend_price', 'INTEGER'],
    ['holiday_price', 'INTEGER'],
    ['holiday_dates', "TEXT NOT NULL DEFAULT '[]'"],
    ['seasonal_price', 'INTEGER'],
    ['seasonal_start', 'TEXT'],
    ['seasonal_end', 'TEXT'],
  ]
  for (const [column, definition] of roomMigrations) {
    if (!roomColumns.has(column)) database.exec(`ALTER TABLE rooms ADD COLUMN ${column} ${definition}`)
  }

  const bookingColumns = new Set(database.pragma('table_info(room_bookings)').map((column) => column.name))
  if (!bookingColumns.has('approval_status')) {
    database.exec("ALTER TABLE room_bookings ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (approval_status IN ('PENDING', 'APPROVED', 'CANCELLED'))")
  }
  if (!bookingColumns.has('number_of_guests')) {
    database.exec('ALTER TABLE room_bookings ADD COLUMN number_of_guests INTEGER NOT NULL DEFAULT 1 CHECK (number_of_guests BETWEEN 1 AND 20)')
  }
  if (!bookingColumns.has('checked_in_at')) database.exec('ALTER TABLE room_bookings ADD COLUMN checked_in_at TEXT')
  if (!bookingColumns.has('checked_out_at')) database.exec('ALTER TABLE room_bookings ADD COLUMN checked_out_at TEXT')

  database.exec(`
    DROP TRIGGER IF EXISTS prevent_room_booking_overlap;
    DROP TRIGGER IF EXISTS prevent_room_booking_update_overlap;
    CREATE TRIGGER prevent_room_booking_overlap
    BEFORE INSERT ON room_bookings
    WHEN NEW.status IN ('BOOKED', 'OCCUPIED')
      AND EXISTS (
        SELECT 1 FROM room_bookings
        WHERE room_id = NEW.room_id
          AND status IN ('BOOKED', 'OCCUPIED')
          AND checked_out_at IS NULL
          AND check_in < NEW.check_out
          AND check_out > NEW.check_in
      )
    BEGIN
      SELECT RAISE(ABORT, 'ROOM_NOT_AVAILABLE');
    END;
    CREATE TRIGGER prevent_room_booking_update_overlap
    BEFORE UPDATE OF room_id, check_in, check_out, status, checked_out_at ON room_bookings
    WHEN NEW.status IN ('BOOKED', 'OCCUPIED')
      AND NEW.checked_out_at IS NULL
      AND EXISTS (
        SELECT 1 FROM room_bookings
        WHERE room_id = NEW.room_id
          AND id <> NEW.id
          AND status IN ('BOOKED', 'OCCUPIED')
          AND checked_out_at IS NULL
          AND check_in < NEW.check_out
          AND check_out > NEW.check_in
      )
    BEGIN
      SELECT RAISE(ABORT, 'ROOM_NOT_AVAILABLE');
    END;
  `)

  const insertCategory = database.prepare('INSERT OR IGNORE INTO room_categories (name) VALUES (?)')
  const seedCategories = database.transaction(() => {
    for (const category of defaultRoomCategories) insertCategory.run(category)
  })
  seedCategories()

  const insertRoom = database.prepare(`
    INSERT INTO rooms
      (id, room_number, room_type, hotel_name, location, price_per_night, facilities, image_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET image_id = excluded.image_id
  `)
  const seedInventory = database.transaction(() => {
    for (const [id, number, type, hotel, location, price, facilities, imageId] of inventory) {
      insertRoom.run(id, number, type, hotel, location, price, JSON.stringify(facilities), imageId)
    }
  })
  seedInventory()
}

export function createRoomRouter(database) {
  initializeRoomTables(database)
  database.pragma('foreign_keys = ON')
  database.pragma('busy_timeout = 5000')
  const router = express.Router()

  const findConflicts = database.prepare(`
    SELECT id, room_id, check_in, check_out, status
    FROM room_bookings
    WHERE status IN ('BOOKED', 'OCCUPIED') AND checked_out_at IS NULL
      AND check_in < ? AND check_out > ?
  `)
  router.get('/', (request, response) => {
    const { checkIn, checkOut } = request.query
    if (!validateStay(checkIn, checkOut)) {
      return response.status(400).json({ message: 'Choose a valid check-in and check-out date.' })
    }

    const minPrice = request.query.minPrice === undefined || String(request.query.minPrice).trim() === ''
      ? 0
      : Number(request.query.minPrice)
    const maxPrice = request.query.maxPrice === undefined || String(request.query.maxPrice).trim() === ''
      ? Number.MAX_SAFE_INTEGER
      : Number(request.query.maxPrice)
    const type = String(request.query.type || '')
    const roomCategories = database.prepare('SELECT name FROM room_categories ORDER BY name').all().map((row) => row.name)
    const location = String(request.query.location || '')
    if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice) || minPrice < 0 || maxPrice < minPrice) {
      return response.status(400).json({ message: 'Enter a valid price range.' })
    }
    if (type && !roomCategories.includes(type)) return response.status(400).json({ message: 'Choose a valid room type.' })

    const allRooms = database.prepare('SELECT * FROM rooms WHERE is_active = 1 ORDER BY price_per_night, room_number').all()
    const allLocations = [...new Set(allRooms.map((room) => room.location))].sort()
    const locationsRooms = location ? allRooms.filter((room) => room.location === location) : allRooms
    const conflicts = findConflicts.all(checkOut, checkIn)
    const conflictsByRoom = new Map()
    for (const booking of conflicts) {
      const current = conflictsByRoom.get(booking.room_id) || []
      current.push(booking)
      conflictsByRoom.set(booking.room_id, current)
    }

    const today = new Date().toISOString().slice(0, 10)
    const classifiedRooms = locationsRooms.map((room) => {
      const bookings = conflictsByRoom.get(room.id) || []
      const status = room.manual_status === 'MAINTENANCE'
        ? 'MAINTENANCE'
        : !room.is_available
          ? 'UNAVAILABLE'
          : bookings.some((booking) => booking.status === 'OCCUPIED'
            || (booking.check_in <= today && booking.check_out > today))
            ? 'OCCUPIED'
            : bookings.length ? 'BOOKED' : 'AVAILABLE'
      return { room, status }
    })

    const listedRooms = classifiedRooms
      .filter(({ room }) => (!type || room.room_type === type)
        && room.price_per_night >= minPrice
        && room.price_per_night <= maxPrice)
      .map(({ room, status }) => ({
        id: room.id,
        roomNumber: room.room_number,
        roomType: room.room_type,
        hotelName: room.hotel_name,
        location: room.location,
        pricePerNight: room.price_per_night,
        facilities: JSON.parse(room.facilities),
        imageUrl: `https://images.unsplash.com/${room.image_id}?auto=format&fit=crop&w=1000&q=85`,
        availabilityStatus: status,
        available: status === 'AVAILABLE',
      }))

    const occupiedRooms = classifiedRooms.filter(({ status }) => status === 'OCCUPIED').length
    const bookedRooms = classifiedRooms.filter(({ status }) => status === 'BOOKED').length
    const availableRooms = classifiedRooms.filter(({ status }) => status === 'AVAILABLE').length
    const maintenanceRooms = classifiedRooms.filter(({ status }) => status === 'MAINTENANCE').length
    return response.json({
      rooms: listedRooms,
      locations: allLocations,
      summary: {
        totalRooms: locationsRooms.length,
        availableRooms,
        bookedRooms,
        occupiedRooms,
        maintenanceRooms,
        unavailableRooms: classifiedRooms.filter(({ status }) => status === 'UNAVAILABLE').length,
      },
      categories: roomCategories,
      stay: { checkIn, checkOut },
    })
  })

  return router
}