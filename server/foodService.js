import { randomUUID } from 'node:crypto'
import express from 'express'
import mysql from 'mysql2/promise'

const menuSeed = [
  { id: 'masala-dosa', category: 'Breakfast', name: 'GrandVista masala dosa', description: 'Crisp rice crepe, spiced potato, coconut chutney, and sambar.', price: 280, image: 'photo-1525351484163-7529414344d8' },
  { id: 'saffron-french-toast', category: 'Breakfast', name: 'Saffron French toast', description: 'Brioche, Kashmiri saffron custard, berries, and cultured cream.', price: 420, image: 'photo-1533089860892-a7c6f0a88666' },
  { id: 'farmhouse-eggs', category: 'Breakfast', name: 'Farmhouse eggs & sourdough', description: 'Two eggs, grilled tomato, herbs, and toasted sourdough.', price: 360, image: 'photo-1490645935967-10de6ba17061' },
  { id: 'banana-walnut-pancakes', category: 'Breakfast', name: 'Banana walnut pancakes', description: 'Buttermilk pancakes, caramelised banana, toasted walnuts, and maple.', price: 390, image: 'photo-1528207776546-365bb710ee93' },
  { id: 'mango-chia-bowl', category: 'Breakfast', name: 'Mango chia breakfast bowl', description: 'Chia pudding, fresh mango, coconut flakes, and house granola.', price: 310, image: 'photo-1517673132405-a56a62b18caf' },
  { id: 'heritage-biryani', category: 'Lunch', name: 'Heritage vegetable biryani', description: 'Dum-cooked basmati, garden vegetables, raita, and salan.', price: 520, image: 'photo-1546069901-ba9599a7e63c' },
  { id: 'coastal-thali', category: 'Lunch', name: 'Coastal fish thali', description: 'Market fish curry, rice, seasonal sides, and house pickle.', price: 680, image: 'photo-1540189549336-e6e99c3679fe' },
  { id: 'paneer-wrap', category: 'Lunch', name: 'Tandoori paneer wrap', description: 'Charred paneer, mint chutney, kachumber, and roomali roti.', price: 420, image: 'photo-1512621776951-a57141f2eefd' },
  { id: 'wild-mushroom-tagliatelle', category: 'Lunch', name: 'Wild mushroom tagliatelle', description: 'Hand-cut pasta, wild mushrooms, parmesan, and thyme.', price: 640, image: 'photo-1473093295043-cdd812d0e601' },
  { id: 'roasted-pumpkin-salad', category: 'Lunch', name: 'Roasted pumpkin & feta salad', description: 'Warm pumpkin, whipped feta, pumpkin seeds, and greens.', price: 460, image: 'photo-1540189549336-e6e99c3679fe' },
  { id: 'tandoori-salmon', category: 'Dinner', name: 'Tandoori salmon', description: 'Clay-oven salmon, saffron pulao, and cucumber raita.', price: 890, image: 'photo-1504674900247-0877df9cc836' },
  { id: 'butter-chicken', category: 'Dinner', name: 'Slow-cooked butter chicken', description: 'Tomato makhani, fenugreek, and warm butter naan.', price: 760, image: 'photo-1547592180-85f173990554' },
  { id: 'paneer-makhani', category: 'Dinner', name: 'Paneer makhani', description: 'Tandoor-finished paneer in a silky tomato and cashew sauce.', price: 620, image: 'photo-1555939594-58d7cb561ad1' },
  { id: 'herb-roasted-chicken', category: 'Dinner', name: 'Herb-roasted chicken', description: 'Free-range chicken, rosemary jus, baby potatoes, and greens.', price: 820, image: 'photo-1532550907401-a500c9a57435' },
  { id: 'kashmiri-rogan-josh', category: 'Dinner', name: 'Kashmiri rogan josh', description: 'Slow-braised lamb, aromatic Kashmiri chilli, and saffron rice.', price: 780, image: 'photo-1631452180519-c014fe946bc7' },
  { id: 'masala-fries', category: 'Snacks', name: 'Chaat masala fries', description: 'Hand-cut potatoes, lime, coriander, and house chaat spice.', price: 240, image: 'photo-1573080496219-bb080dd4f877' },
  { id: 'aloo-tikki', category: 'Snacks', name: 'Aloo tikki sliders', description: 'Crisp potato patties, tamarind glaze, and soft milk buns.', price: 320, image: 'photo-1626082927389-6cd097cdc6ec' },
  { id: 'cheese-board', category: 'Snacks', name: 'Indian cheese & crackers', description: 'Small-batch cheeses, seasonal fruit, and seeded crackers.', price: 480, image: 'photo-1534939561126-855b8675edd7' },
  { id: 'bombay-grilled-sandwich', category: 'Snacks', name: 'Bombay grilled sandwich', description: 'Toasted sourdough, spiced potato, tomato, and green chutney.', price: 340, image: 'photo-1528735602780-2552fd46c7af' },
  { id: 'chilli-garlic-spring-rolls', category: 'Snacks', name: 'Chilli garlic spring rolls', description: 'Crisp vegetable rolls with a sweet chilli dipping sauce.', price: 290, image: 'photo-1626082927389-6cd097cdc6ec' },
  { id: 'gulab-cheesecake', category: 'Desserts', name: 'Gulab jamun cheesecake', description: 'Baked cheesecake, rose syrup, pistachio, and warm gulab jamun.', price: 340, image: 'photo-1488477181946-6428a0291777' },
  { id: 'mango-kulfi', category: 'Desserts', name: 'Alphonso mango kulfi', description: 'Slow-set mango kulfi with toasted pistachio and cardamom.', price: 220, image: 'photo-1563805042-7684c019e1cb' },
  { id: 'chocolate-tart', category: 'Desserts', name: 'Dark chocolate tart', description: 'Valrhona chocolate, sea salt, and a crisp cocoa shell.', price: 390, image: 'photo-1551024506-0bccd828d307' },
  { id: 'pistachio-opera-cake', category: 'Desserts', name: 'Pistachio opera cake', description: 'Layers of almond sponge, pistachio cream, and dark chocolate.', price: 410, image: 'photo-1578985545062-69928b1d9587' },
  { id: 'lemon-meringue-tart', category: 'Desserts', name: 'Lemon meringue tart', description: 'Bright lemon curd, toasted meringue, and buttery pastry.', price: 360, image: 'photo-1519915028121-7d3463d20b13' },
  { id: 'masala-chai', category: 'Beverages', name: 'GrandVista masala chai', description: 'Slow-brewed Assam tea, warming spice, and your choice of milk.', price: 140, image: 'photo-1544145945-f90425340c7e' },
  { id: 'filter-coffee', category: 'Beverages', name: 'South Indian filter coffee', description: 'Fresh-ground Arabica and chicory, poured traditionally.', price: 180, image: 'photo-1495474472287-4d71bcdd2085' },
  { id: 'kokum-spritz', category: 'Beverages', name: 'Kokum & lime spritz', description: 'House kokum cordial, fresh lime, mint, and sparkling water.', price: 260, image: 'photo-1514362545857-3bc16c4c7d1b' },
  { id: 'iced-masala-cold-brew', category: 'Beverages', name: 'Iced masala cold brew', description: 'Slow-steeped coffee, gentle spice, and a touch of jaggery.', price: 240, image: 'photo-1515823064-d6e0c04616a7' },
  { id: 'fresh-orange-juice', category: 'Beverages', name: 'Fresh orange juice', description: 'Freshly pressed seasonal oranges, served chilled.', price: 220, image: 'photo-1600271886742-f049cd451bba' },
]

const statusTransitions = {
  Pending: new Set(['Preparing', 'Cancelled']),
  Preparing: new Set(['Delivered', 'Cancelled']),
  Delivered: new Set(),
  Cancelled: new Set(),
}

const menuImageUrl = (imageId) =>
  `https://images.unsplash.com/${imageId}?auto=format&fit=crop&w=900&q=85`

function publicMenuItem(item) {
  return {
    id: item.id,
    category: item.category,
    name: item.name,
    description: item.description,
    price: Number(item.price),
    imageUrl: menuImageUrl(item.image_id || item.image),
  }
}

export function createFoodRouter({ database, requireSession, requireManager }) {
  const router = express.Router()
  const hasMysqlConfig = Boolean(
    process.env.FOOD_DB_HOST && process.env.FOOD_DB_USER && process.env.FOOD_DB_NAME,
  )
  const pool = hasMysqlConfig ? mysql.createPool({
    host: process.env.FOOD_DB_HOST,
    port: Number(process.env.FOOD_DB_PORT || 3306),
    user: process.env.FOOD_DB_USER,
    password: process.env.FOOD_DB_PASSWORD || '',
    database: process.env.FOOD_DB_NAME,
    waitForConnections: true,
    connectionLimit: 8,
    queueLimit: 0,
    decimalNumbers: true,
    ...(process.env.FOOD_DB_SSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
  }) : null

  let initialization
  async function ensureDatabase() {
    if (!pool) return false
    if (!initialization) {
      initialization = (async () => {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS gv_food_menu (
            id VARCHAR(64) PRIMARY KEY,
            category VARCHAR(32) NOT NULL,
            name VARCHAR(120) NOT NULL,
            description VARCHAR(500) NOT NULL,
            price DECIMAL(10, 2) NOT NULL,
            image_id VARCHAR(120) NOT NULL,
            is_available BOOLEAN NOT NULL DEFAULT TRUE,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `)
        await pool.query(`
          CREATE TABLE IF NOT EXISTS gv_food_orders (
            id CHAR(36) PRIMARY KEY,
            user_id CHAR(36) NOT NULL,
            room_number VARCHAR(16) NOT NULL,
            status ENUM('Pending', 'Preparing', 'Delivered', 'Cancelled') NOT NULL DEFAULT 'Pending',
            total_price DECIMAL(10, 2) NOT NULL,
            created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
            INDEX gv_orders_user_created (user_id, created_at)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `)
        await pool.query(`
          CREATE TABLE IF NOT EXISTS gv_food_order_items (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            order_id CHAR(36) NOT NULL,
            menu_item_id VARCHAR(64) NOT NULL,
            item_name VARCHAR(120) NOT NULL,
            unit_price DECIMAL(10, 2) NOT NULL,
            quantity SMALLINT UNSIGNED NOT NULL,
            CONSTRAINT gv_food_items_order_fk FOREIGN KEY (order_id)
              REFERENCES gv_food_orders(id) ON DELETE CASCADE,
            CONSTRAINT gv_food_items_menu_fk FOREIGN KEY (menu_item_id)
              REFERENCES gv_food_menu(id),
            INDEX gv_food_items_order (order_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `)

        const seedStatement = `
          INSERT INTO gv_food_menu (id, category, name, description, price, image_id, is_available)
          VALUES (?, ?, ?, ?, ?, ?, TRUE)
          ON DUPLICATE KEY UPDATE
            category = VALUES(category), name = VALUES(name),
            description = VALUES(description), price = VALUES(price),
            image_id = VALUES(image_id)
        `
        for (const item of menuSeed) {
          await pool.execute(seedStatement, [
            item.id, item.category, item.name, item.description, item.price, item.image,
          ])
        }
      })().catch((error) => {
        initialization = null
        throw error
      })
    }
    await initialization
    return true
  }

  function serviceUnavailable(response) {
    return response.status(503).json({
      message: 'Food Ordering Service is unavailable. Configure its MySQL connection in .env.',
    })
  }

  async function loadOrders(userId, includeCustomer = false) {
    const userFilter = userId === null ? '' : 'WHERE o.user_id = ?'
    const parameters = userId === null ? [] : [userId]
    const [rows] = await pool.execute(`
      SELECT o.id, o.user_id, o.room_number, o.status, o.total_price, o.created_at,
        i.menu_item_id, i.item_name, i.unit_price, i.quantity
      FROM gv_food_orders o
      LEFT JOIN gv_food_order_items i ON i.order_id = o.id
      ${userFilter}
      ORDER BY o.created_at DESC
      LIMIT 200
    `, parameters)

    const orders = new Map()
    for (const row of rows) {
      if (!orders.has(row.id)) {
        orders.set(row.id, {
          id: row.id,
          ...(includeCustomer ? { userId: row.user_id } : {}),
          roomNumber: row.room_number,
          status: row.status,
          totalPrice: Number(row.total_price),
          createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
          items: [],
        })
      }
      if (row.menu_item_id) {
        orders.get(row.id).items.push({
          foodId: row.menu_item_id,
          name: row.item_name,
          price: Number(row.unit_price),
          quantity: row.quantity,
        })
      }
    }
    return [...orders.values()]
  }

  router.get('/menu', async (_request, response) => {
    try {
      if (!await ensureDatabase()) {
        return response.status(503).json({
          serviceReady: false,
          message: 'Configure Food Service MySQL settings to enable order placement.',
          items: menuSeed.map(publicMenuItem),
        })
      }
      const [rows] = await pool.query(`
        SELECT id, category, name, description, price, image_id
        FROM gv_food_menu WHERE is_available = TRUE
        ORDER BY FIELD(category, 'Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts', 'Beverages'), name
      `)
      return response.json({ serviceReady: true, items: rows.map(publicMenuItem) })
    } catch (error) {
      console.error('Food menu unavailable:', error.message)
      return response.status(503).json({
        serviceReady: false,
        message: 'Food Ordering Service cannot connect to MySQL. Check its connection settings.',
        items: menuSeed.map(publicMenuItem),
      })
    }
  })

  router.get('/manage/menu', requireSession, requireManager, async (_request, response) => {
    try {
      if (!await ensureDatabase()) return serviceUnavailable(response)
      const [rows] = await pool.query(`
        SELECT id, category, name, description, price, image_id, is_available
        FROM gv_food_menu
        ORDER BY FIELD(category, 'Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts', 'Beverages'), name
      `)
      return response.json({ items: rows.map((item) => ({ ...publicMenuItem(item), isAvailable: Boolean(item.is_available) })) })
    } catch (error) {
      console.error('Manager food menu unavailable:', error.message)
      return serviceUnavailable(response)
    }
  })

  router.post('/manage/menu', requireSession, requireManager, async (request, response) => {
    const categories = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts', 'Beverages'])
    const name = String(request.body?.name || '').trim()
    const category = String(request.body?.category || '')
    const description = String(request.body?.description || '').trim()
    const price = Number(request.body?.price)
    const imageId = String(request.body?.imageId || '').trim()
    const id = String(request.body?.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))
    if (!/^[a-z0-9-]{2,64}$/.test(id) || name.length < 2 || name.length > 120 || !categories.has(category)
      || description.length < 5 || description.length > 500 || !Number.isSafeInteger(price) || price < 1
      || !/^[a-zA-Z0-9-]{8,120}$/.test(imageId)) {
      return response.status(400).json({ message: 'Enter a valid name, category, description, price, and Unsplash image ID.' })
    }
    try {
      if (!await ensureDatabase()) return serviceUnavailable(response)
      await pool.execute(`
        INSERT INTO gv_food_menu (id, category, name, description, price, image_id, is_available)
        VALUES (?, ?, ?, ?, ?, ?, TRUE)
      `, [id, category, name, description, price, imageId])
      return response.status(201).json({ item: { id, category, name, description, price, imageUrl: menuImageUrl(imageId), isAvailable: true } })
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return response.status(409).json({ message: 'A food item with this ID already exists.' })
      console.error('Food item could not be added:', error.message)
      return serviceUnavailable(response)
    }
  })

  router.patch('/manage/menu/:foodId', requireSession, requireManager, async (request, response) => {
    const categories = new Set(['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Desserts', 'Beverages'])
    const { category, name, description, price, imageId } = request.body || {}
    if (!categories.has(category) || typeof name !== 'string' || name.trim().length < 2
      || name.trim().length > 120 || typeof description !== 'string' || description.trim().length < 5
      || description.trim().length > 500 || !Number.isSafeInteger(Number(price)) || Number(price) < 1
      || typeof imageId !== 'string' || !/^[a-zA-Z0-9-]{8,120}$/.test(imageId)) {
      return response.status(400).json({ message: 'Enter a valid name, category, description, price, and Unsplash image ID.' })
    }
    try {
      if (!await ensureDatabase()) return serviceUnavailable(response)
      const [result] = await pool.execute(`
        UPDATE gv_food_menu SET category = ?, name = ?, description = ?, price = ?, image_id = ?
        WHERE id = ?
      `, [category, name.trim(), description.trim(), Number(price), imageId, request.params.foodId])
      if (!result.affectedRows) return response.status(404).json({ message: 'Food item not found.' })
      return response.json({ message: 'Food item updated.' })
    } catch (error) {
      console.error('Food item could not be updated:', error.message)
      return serviceUnavailable(response)
    }
  })

  router.delete('/manage/menu/:foodId', requireSession, requireManager, async (request, response) => {
    try {
      if (!await ensureDatabase()) return serviceUnavailable(response)
      const [result] = await pool.execute(
        'UPDATE gv_food_menu SET is_available = FALSE WHERE id = ?',
        [request.params.foodId],
      )
      if (!result.affectedRows) return response.status(404).json({ message: 'Food item not found.' })
      return response.json({ message: 'Food item removed from the menu.' })
    } catch (error) {
      console.error('Food item could not be removed:', error.message)
      return serviceUnavailable(response)
    }
  })

  router.get('/rooms', (_request, response) => {
    try {
      const rooms = database.prepare(`
        SELECT room_number AS roomNumber FROM rooms
        ORDER BY LENGTH(room_number), room_number
      `).all()
      return response.json({ rooms })
    } catch (error) {
      console.error('Food delivery rooms unavailable:', error.message)
      return response.status(503).json({ message: 'Room list is temporarily unavailable.' })
    }
  })

  router.get('/orders', requireSession, async (request, response) => {
    try {
      if (!await ensureDatabase()) return serviceUnavailable(response)
      return response.json({ orders: await loadOrders(request.authUser.id) })
    } catch (error) {
      console.error('Food orders unavailable:', error.message)
      return serviceUnavailable(response)
    }
  })

  router.get('/manage/orders', requireSession, requireManager, async (_request, response) => {
    try {
      if (!await ensureDatabase()) return serviceUnavailable(response)
      const orders = await loadOrders(null, true)
      return response.json({ orders: orders.map((order) => {
        const customer = database.prepare('SELECT full_name, email, phone_number FROM users WHERE id = ?').get(order.userId)
        return { ...order, customer: customer ? { fullName: customer.full_name, email: customer.email, phoneNumber: customer.phone_number } : null }
      }) })
    } catch (error) {
      console.error('Manager food orders unavailable:', error.message)
      return serviceUnavailable(response)
    }
  })

  router.post('/orders', requireSession, async (request, response) => {
    const roomNumber = String(request.body?.roomNumber || '').trim()
    const requestedItems = request.body?.items
    if (!roomNumber || !Array.isArray(requestedItems) || requestedItems.length === 0 || requestedItems.length > 30) {
      return response.status(400).json({ message: 'Choose a delivery room and at least one menu item.' })
    }

    const quantities = new Map()
    for (const item of requestedItems) {
      if (typeof item.foodId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        return response.status(400).json({ message: 'Each item must have a valid ID and a quantity from 1 to 20.' })
      }
      const quantity = (quantities.get(item.foodId) || 0) + item.quantity
      if (quantity > 20) return response.status(400).json({ message: 'An item quantity cannot exceed 20.' })
      quantities.set(item.foodId, quantity)
    }

    const room = database.prepare('SELECT room_number FROM rooms WHERE room_number = ?').get(roomNumber)
    if (!room) return response.status(400).json({ message: 'Choose a valid GrandVista room number.' })

    let connection
    try {
      if (!await ensureDatabase()) return serviceUnavailable(response)
      connection = await pool.getConnection()
      await connection.beginTransaction()

      const foodIds = [...quantities.keys()]
      const placeholders = foodIds.map(() => '?').join(',')
      const [menuItems] = await connection.execute(`
        SELECT id, name, price FROM gv_food_menu
        WHERE is_available = TRUE AND id IN (${placeholders})
        FOR UPDATE
      `, foodIds)
      if (menuItems.length !== foodIds.length) {
        await connection.rollback()
        return response.status(400).json({ message: 'One or more selected dishes are no longer available.' })
      }

      const itemById = new Map(menuItems.map((item) => [item.id, item]))
      const orderItems = foodIds.map((id) => ({
        foodId: id,
        name: itemById.get(id).name,
        price: Number(itemById.get(id).price),
        quantity: quantities.get(id),
      }))
      const totalCents = orderItems.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0)
      const totalPrice = (totalCents / 100).toFixed(2)
      const orderId = randomUUID()
      await connection.execute(`
        INSERT INTO gv_food_orders (id, user_id, room_number, status, total_price)
        VALUES (?, ?, ?, 'Pending', ?)
      `, [orderId, request.authUser.id, roomNumber, totalPrice])

      const itemValues = orderItems.map(() => '(?, ?, ?, ?, ?)').join(',')
      const itemParameters = orderItems.flatMap((item) => [
        orderId, item.foodId, item.name, item.price.toFixed(2), item.quantity,
      ])
      await connection.execute(`
        INSERT INTO gv_food_order_items (order_id, menu_item_id, item_name, unit_price, quantity)
        VALUES ${itemValues}
      `, itemParameters)
      await connection.commit()

      return response.status(201).json({
        order: {
          id: orderId,
          roomNumber,
          status: 'Pending',
          totalPrice: Number(totalPrice),
          createdAt: new Date().toISOString(),
          items: orderItems,
        },
      })
    } catch (error) {
      if (connection) await connection.rollback().catch(() => {})
      console.error('Food order could not be placed:', error.message)
      return serviceUnavailable(response)
    } finally {
      connection?.release()
    }
  })

  router.patch('/orders/:orderId/status', requireSession, requireManager, async (request, response) => {
    const nextStatus = request.body?.status
    if (!Object.hasOwn(statusTransitions, nextStatus)) {
      return response.status(400).json({ message: 'Choose Pending, Preparing, Delivered, or Cancelled.' })
    }

    let connection
    try {
      if (!await ensureDatabase()) return serviceUnavailable(response)
      connection = await pool.getConnection()
      await connection.beginTransaction()
      const [orders] = await connection.execute(
        'SELECT status FROM gv_food_orders WHERE id = ? FOR UPDATE',
        [request.params.orderId],
      )
      if (!orders.length) {
        await connection.rollback()
        return response.status(404).json({ message: 'Order not found.' })
      }
      const currentStatus = orders[0].status
      if (!statusTransitions[currentStatus]?.has(nextStatus)) {
        await connection.rollback()
        return response.status(409).json({ message: `An order cannot move from ${currentStatus} to ${nextStatus}.` })
      }
      await connection.execute('UPDATE gv_food_orders SET status = ? WHERE id = ?', [nextStatus, request.params.orderId])
      await connection.commit()
      return response.json({ id: request.params.orderId, status: nextStatus })
    } catch (error) {
      if (connection) await connection.rollback().catch(() => {})
      console.error('Food order status could not be updated:', error.message)
      return serviceUnavailable(response)
    } finally {
      connection?.release()
    }
  })

  return router
}