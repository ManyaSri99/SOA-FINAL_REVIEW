import { randomBytes, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import bcrypt from 'bcryptjs'
import cors from 'cors'
import Database from 'better-sqlite3'
import express from 'express'
import jwt from 'jsonwebtoken'
import { createRoomRouter } from './roomService.js'
import { createDestinationRouter } from './destinationService.js'
import { createFoodRouter } from './foodService.js'
import { createPaymentRouter } from './paymentService.js'
import { createManagerRouter } from './managerService.js'

const app = express()
const port = Number(process.env.AUTH_PORT || 4000)
const isProduction = process.env.NODE_ENV === 'production'
const jwtSecret = process.env.JWT_SECRET || (isProduction ? '' : randomBytes(48).toString('hex'))
const cookieName = 'gv_session'
const sessionDurationMs = 8 * 60 * 60 * 1000
const roles = new Set(['CUSTOMER', 'MANAGER', 'ADMIN'])

if (!jwtSecret) throw new Error('JWT_SECRET must be set in production.')

const databasePath = process.env.AUTH_DB_PATH
  ? resolve(process.env.AUTH_DB_PATH)
  : resolve('server/data/grandvista-auth.sqlite')
mkdirSync(dirname(databasePath), { recursive: true })

const database = new Database(databasePath)
database.pragma('journal_mode = WAL')
database.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    phone_number TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER', 'MANAGER', 'ADMIN')),
    token_version INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`)

const findUserByEmail = database.prepare('SELECT * FROM users WHERE email = ?')
const findUserById = database.prepare('SELECT * FROM users WHERE id = ?')
const publicUser = (user) => ({
  id: user.id,
  fullName: user.full_name,
  email: user.email,
  phoneNumber: user.phone_number,
  role: user.role,
})

const bootstrapEmail = process.env.AUTH_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase()
const bootstrapPassword = process.env.AUTH_BOOTSTRAP_ADMIN_PASSWORD
if (bootstrapEmail && bootstrapPassword && !findUserByEmail.get(bootstrapEmail)) {
  const hash = bcrypt.hashSync(bootstrapPassword, 12)
  database.prepare(`
    INSERT INTO users (id, full_name, email, phone_number, password_hash, role)
    VALUES (?, 'GrandVista Administrator', ?, '', ?, 'ADMIN')
  `).run(randomUUID(), bootstrapEmail, hash)
}

app.use(cors({
  origin: process.env.AUTH_CORS_ORIGIN || 'http://127.0.0.1:5173',
  credentials: true,
}))
app.use(express.json({ limit: '16kb' }))

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'strict',
  path: '/',
  maxAge: sessionDurationMs,
}

function readCookie(request, name) {
  const item = request.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null
}

function requireSession(request, response, next) {
  const token = readCookie(request, cookieName)
  if (!token) return response.status(401).json({ message: 'Please sign in to continue.' })

  try {
    const claims = jwt.verify(token, jwtSecret, {
      issuer: 'grandvista-auth',
      audience: 'grandvista-web',
    })
    const user = findUserById.get(claims.sub)
    if (!user || user.token_version !== claims.version) throw new Error('Session is no longer valid.')
    request.authUser = user
    return next()
  } catch {
    response.clearCookie(cookieName, cookieOptions)
    return response.status(401).json({ message: 'Your session has expired. Please sign in again.' })
  }
}

function requireRole(role) {
  return (request, response, next) => {
    if (request.authUser?.role !== role) {
      return response.status(403).json({ message: 'You do not have permission to perform this action.' })
    }
    return next()
  }
}

function validatePassword(password) {
  return typeof password === 'string'
    && password.length >= 8
    && /[A-Za-z]/.test(password)
    && /\d/.test(password)
}

function validateEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

app.get('/api/auth/health', (_request, response) => response.json({ status: 'ok' }))

app.post('/api/auth/register', async (request, response, next) => {
  const fullName = String(request.body?.fullName || '').trim()
  const email = String(request.body?.email || '').trim().toLowerCase()
  const phoneNumber = String(request.body?.phoneNumber || '').trim()
  const password = request.body?.password
  const role = String(request.body?.role || 'CUSTOMER').toUpperCase()

  if (fullName.length < 2 || fullName.length > 80) {
    return response.status(400).json({ message: 'Enter your full name (2 to 80 characters).' })
  }
  if (!validateEmail(email)) return response.status(400).json({ message: 'Enter a valid email address.' })
  if (!/^\+?[\d\s().-]{7,20}$/.test(phoneNumber)) {
    return response.status(400).json({ message: 'Enter a valid phone number.' })
  }
  if (!validatePassword(password)) {
    return response.status(400).json({ message: 'Use at least 8 characters, including a letter and a number.' })
  }
  if (!['CUSTOMER', 'MANAGER'].includes(role)) {
    return response.status(400).json({ message: 'Choose Customer or Manager when creating an account.' })
  }

  try {
    const passwordHash = await bcrypt.hash(password, 12)
    const user = {
      id: randomUUID(),
      full_name: fullName,
      email,
      phone_number: phoneNumber,
      password_hash: passwordHash,
      role,
      token_version: 0,
    }
    database.prepare(`
      INSERT INTO users (id, full_name, email, phone_number, password_hash, role)
      VALUES (@id, @full_name, @email, @phone_number, @password_hash, @role)
    `).run(user)
    return response.status(201).json({ message: 'Account created.', user: publicUser(user) })
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return response.status(409).json({ message: 'An account with this email already exists.' })
    }
    return next(error)
  }
})

app.post('/api/auth/login', async (request, response, next) => {
  const email = String(request.body?.email || '').trim().toLowerCase()
  const password = request.body?.password
  if (!validateEmail(email) || typeof password !== 'string' || password.length === 0) {
    return response.status(400).json({ message: 'Enter a valid email address and password.' })
  }

  try {
    const user = findUserByEmail.get(email)
    const passwordMatches = await bcrypt.compare(password, user?.password_hash || '$2a$12$invalidhashinvalidhashinvalidhashinvalidhashinvalidhashinv')
    if (!user || !passwordMatches) {
      return response.status(401).json({ message: 'Email or password is incorrect.' })
    }

    const token = jwt.sign({ version: user.token_version }, jwtSecret, {
      subject: user.id,
      issuer: 'grandvista-auth',
      audience: 'grandvista-web',
      expiresIn: '8h',
    })
    response.cookie(cookieName, token, cookieOptions)
    return response.json({ user: publicUser(user) })
  } catch (error) {
    return next(error)
  }
})

app.get('/api/auth/me', requireSession, (request, response) => {
  response.json({ user: publicUser(request.authUser) })
})

app.post('/api/auth/logout', (_request, response) => {
  response.clearCookie(cookieName, cookieOptions)
  response.json({ message: 'Signed out.' })
})

app.patch('/api/auth/users/:userId/role', requireSession, requireRole('ADMIN'), (request, response) => {
  const role = String(request.body?.role || '').toUpperCase()
  if (!roles.has(role)) return response.status(400).json({ message: 'Choose CUSTOMER, MANAGER, or ADMIN.' })
  const result = database.prepare(`
    UPDATE users SET role = ?, token_version = token_version + 1 WHERE id = ?
  `).run(role, request.params.userId)
  if (!result.changes) return response.status(404).json({ message: 'Account not found.' })
  return response.json({ user: publicUser(findUserById.get(request.params.userId)) })
})

app.use('/api/rooms', createRoomRouter(database))
app.use('/api/payments', createPaymentRouter(database, requireSession))
app.use('/api/manager', createManagerRouter({ database, requireSession, requireRole }))
app.use('/api/destinations', createDestinationRouter(database))
app.use('/api/food', createFoodRouter({ database, requireSession, requireManager: requireRole('MANAGER') }))

app.use((_request, response) => response.status(404).json({ message: 'Auth endpoint not found.' }))
app.use((error, _request, response, _next) => {
  if (error instanceof SyntaxError && 'body' in error) {
    return response.status(400).json({ message: 'Request body must be valid JSON.' })
  }
  console.error('Auth service error:', error.message)
  return response.status(500).json({ message: 'The authentication service encountered an error.' })
})

app.listen(port, () => {
  console.log(`GrandVista Auth Service listening on http://127.0.0.1:${port}`)
})