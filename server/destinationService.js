import express from 'express'

const destinationData = [
  {
    slug: 'goa', name: 'Goa', region: 'Western coast',
    description: 'Portuguese-era lanes, palm-lined shores, and long evenings that move at their own pace.',
    attractions: ['Fontainhas', 'Basilica of Bom Jesus', 'Candolim Beach'],
    image: 'photo-1512343879784-a960bf40e7f2',
    hotels: [
      ['goa-miramar', 'GrandVista Miramar House', 'Panaji', 'A gracious heritage stay close to the Latin Quarter.', 8900, 'photo-1611892440504-42a792e24d32'],
      ['goa-candolim', 'GrandVista Candolim Palace', 'Candolim', 'A serene coastal residence with garden suites.', 10500, 'photo-1616594039964-ae9021a400a0'],
    ],
  },
  {
    slug: 'hyderabad', name: 'Hyderabad', region: 'Telangana',
    description: 'A city of domes and Deccan history, with a lively food scene and a modern pulse.',
    attractions: ['Charminar', 'Golconda Fort', 'Chowmahalla Palace'],
    image: 'photo-1623682242746-285312daf926',
    hotels: [
      ['hyderabad-deccan', 'GrandVista Deccan House', 'Banjara Hills', 'A polished city retreat near Hyderabad’s best dining.', 6500, 'photo-1618221195710-dd6b41faaea6'],
      ['hyderabad-charminar', 'GrandVista Charminar Courtyard', 'Old City', 'An intimate base for exploring the historic quarter.', 8200, 'photo-1616486338812-3dadae4b4ace'],
    ],
  },
  {
    slug: 'vijayawada', name: 'Vijayawada', region: 'Andhra Pradesh',
    description: 'Riverfront mornings, hilltop temples, and a warm welcome in the heart of Andhra Pradesh.',
    attractions: ['Kanaka Durga Temple', 'Prakasam Barrage', 'Undavalli Caves'],
    image: 'photo-1582510003544-4d00b7f74220',
    hotels: [
      ['vijayawada-krishna', 'GrandVista Krishna View', 'Bhavanipuram', 'A calm riverside address with generous city views.', 4800, 'photo-1615874959474-d609969a20ed'],
      ['vijayawada-amaravati', 'GrandVista Amaravati Grand', 'MG Road', 'Considered comfort steps from the city centre.', 6100, 'photo-1600607687939-ce8a6c25118c'],
    ],
  },
  {
    slug: 'bengaluru', name: 'Bengaluru', region: 'Karnataka',
    description: 'Leafy avenues, garden escapes, and a creative city best discovered one neighbourhood at a time.',
    attractions: ['Bengaluru Palace', 'Lalbagh Botanical Garden', 'Cubbon Park'],
    image: 'photo-1596176530529-78163a4f7af2',
    hotels: [
      ['bengaluru-cubbon', 'GrandVista Cubbon House', 'Central Bengaluru', 'An elegant city base beside leafy parkland.', 7200, 'photo-1600210492486-724fe5c67fb0'],
      ['bengaluru-garden', 'GrandVista Garden City', 'Whitefield', 'Quietly refined rooms in Bengaluru’s eastern quarter.', 9500, 'photo-1600607687920-4e2a09cf159d'],
    ],
  },
  {
    slug: 'chennai', name: 'Chennai', region: 'Tamil Nadu',
    description: 'A soulful coastal capital where classical culture meets a wide, welcoming shoreline.',
    attractions: ['Marina Beach', 'Kapaleeshwarar Temple', 'Fort St. George'],
    image: 'photo-1509356843151-3e7d96241e11',
    hotels: [
      ['chennai-marina', 'GrandVista Marina House', 'Triplicane', 'A relaxed, artful stay beside the city’s famous shore.', 6900, 'photo-1600210492493-0946911123ea'],
      ['chennai-adyar', 'GrandVista Adyar Residency', 'Adyar', 'A leafy sanctuary with easy access to the city.', 8500, 'photo-1616486029423-aaa4789e8c9a'],
    ],
  },
  {
    slug: 'kerala', name: 'Kerala', region: 'Southern India',
    description: 'Tea-scented hills, spice gardens, and a slower rhythm shaped by land and water.',
    attractions: ['Munnar tea gardens', 'Fort Kochi', 'Alleppey backwaters'],
    image: 'photo-1602216056096-3b40cc0c9944',
    hotels: [
      ['kerala-backwater', 'GrandVista Backwater House', 'Alappuzha', 'A tranquil hideaway along Kerala’s storied waterways.', 7800, 'photo-1611892440504-42a792e24d32'],
      ['kerala-munnar', 'GrandVista Munnar Estate', 'Munnar', 'A hillside retreat framed by tea-covered slopes.', 9200, 'photo-1616594039964-ae9021a400a0'],
    ],
  },
  {
    slug: 'mumbai', name: 'Mumbai', region: 'Maharashtra',
    description: 'A city of sea-facing promenades, storied architecture, and energy that never stands still.',
    attractions: ['Gateway of India', 'Marine Drive', 'Elephanta Caves'],
    image: 'photo-1570168007204-dfb528c6958f',
    hotels: [
      ['mumbai-marine', 'GrandVista Marine Drive', 'Churchgate', 'A classic city address overlooking the Arabian Sea.', 12500, 'photo-1618221195710-dd6b41faaea6'],
      ['mumbai-colaba', 'GrandVista Colaba House', 'Colaba', 'A warm, design-led stay in South Mumbai.', 10800, 'photo-1616486338812-3dadae4b4ace'],
    ],
  },
  {
    slug: 'jaipur', name: 'Jaipur', region: 'Rajasthan',
    description: 'Rose-coloured façades, intricate craft, and the generous hospitality of Rajasthan.',
    attractions: ['Amber Fort', 'Hawa Mahal', 'City Palace'],
    image: 'photo-1477587458883-47145ed94245',
    hotels: [
      ['jaipur-pink-city', 'GrandVista Pink City Palace', 'Civil Lines', 'A stately retreat inspired by Jaipur’s royal heritage.', 8400, 'photo-1600607687939-ce8a6c25118c'],
      ['jaipur-amber', 'GrandVista Amber Courtyard', 'Amer', 'A peaceful courtyard stay close to Amber Fort.', 11000, 'photo-1600210492486-724fe5c67fb0'],
    ],
  },
]

const imageUrl = (imageId, width = 1100) =>
  `https://images.unsplash.com/${imageId}?auto=format&fit=crop&w=${width}&q=85`

function initializeDestinationTables(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS destinations (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      description TEXT NOT NULL,
      attractions TEXT NOT NULL,
      image_id TEXT NOT NULL,
      sort_order INTEGER NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS destination_hotels (
      id TEXT PRIMARY KEY,
      destination_slug TEXT NOT NULL REFERENCES destinations(slug) ON DELETE CASCADE,
      name TEXT NOT NULL,
      area TEXT NOT NULL,
      description TEXT NOT NULL,
      starting_price INTEGER NOT NULL CHECK (starting_price > 0),
      image_id TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1))
    );

    CREATE INDEX IF NOT EXISTS destination_hotels_lookup
      ON destination_hotels (destination_slug, is_available, starting_price);
  `)

  const saveDestination = database.prepare(`
    INSERT INTO destinations (slug, name, region, description, attractions, image_id, sort_order)
    VALUES (@slug, @name, @region, @description, @attractions, @image_id, @sort_order)
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      region = excluded.region,
      description = excluded.description,
      attractions = excluded.attractions,
      image_id = excluded.image_id,
      sort_order = excluded.sort_order
  `)
  const saveHotel = database.prepare(`
    INSERT INTO destination_hotels
      (id, destination_slug, name, area, description, starting_price, image_id, is_available)
    VALUES (@id, @destination_slug, @name, @area, @description, @starting_price, @image_id, 1)
    ON CONFLICT(id) DO UPDATE SET
      destination_slug = excluded.destination_slug,
      name = excluded.name,
      area = excluded.area,
      description = excluded.description,
      starting_price = excluded.starting_price,
      image_id = excluded.image_id,
      is_available = excluded.is_available
  `)

  const seed = database.transaction(() => {
    destinationData.forEach((destination, index) => {
      saveDestination.run({
        slug: destination.slug,
        name: destination.name,
        region: destination.region,
        description: destination.description,
        attractions: JSON.stringify(destination.attractions),
        image_id: destination.image,
        sort_order: index,
      })
      for (const [id, name, area, description, startingPrice, imageId] of destination.hotels) {
        saveHotel.run({
          id,
          destination_slug: destination.slug,
          name,
          area,
          description,
          starting_price: startingPrice,
          image_id: imageId,
        })
      }
    })
  })
  seed()
}

export function createDestinationRouter(database) {
  initializeDestinationTables(database)
  const router = express.Router()
  const findDestination = database.prepare('SELECT * FROM destinations WHERE slug = ?')

  router.get('/', (_request, response) => {
    const destinations = database.prepare(`
      SELECT d.*, COUNT(h.id) AS hotel_count, MIN(h.starting_price) AS starting_price
      FROM destinations d
      LEFT JOIN destination_hotels h
        ON h.destination_slug = d.slug AND h.is_available = 1
      GROUP BY d.slug
      ORDER BY d.sort_order
    `).all()

    return response.json({ destinations: destinations.map((destination) => ({
      slug: destination.slug,
      name: destination.name,
      region: destination.region,
      description: destination.description,
      attractions: JSON.parse(destination.attractions),
      imageUrl: imageUrl(destination.image_id),
      availableHotels: destination.hotel_count,
      startingPrice: destination.starting_price,
    })) })
  })

  router.get('/:slug/hotels', (request, response) => {
    const destination = findDestination.get(request.params.slug)
    if (!destination) return response.status(404).json({ message: 'Destination not found.' })

    const hotels = database.prepare(`
      SELECT id, name, area, description, starting_price, image_id
      FROM destination_hotels
      WHERE destination_slug = ? AND is_available = 1
      ORDER BY starting_price, name
    `).all(destination.slug)

    return response.json({
      destination: { slug: destination.slug, name: destination.name },
      hotels: hotels.map((hotel) => ({
        id: hotel.id,
        name: hotel.name,
        area: hotel.area,
        description: hotel.description,
        startingPrice: hotel.starting_price,
        imageUrl: imageUrl(hotel.image_id, 900),
      })),
    })
  })

  return router
}