import express from 'express'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { rateLimit } from 'express-rate-limit'
import { randomBytes, randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import {
  expenseCategories,
  transactionTypes,
  validateTransaction,
} from '../shared/transactions.js'
import {
  hashPassword,
  hashToken,
  sessionDuration,
  validateCredentials,
  verifyPassword,
} from './auth.js'

const columns = 'id, description, amount_cents, type, category, date'
const toTransaction = ({ amount_cents, ...row }) => ({
  ...row,
  amount: amount_cents / 100,
})

export async function createApp({
  db,
  origin = 'http://localhost:5173',
  production = false,
  authLimit = 20,
  now = Date.now,
  staticDir,
} = {}) {
  const app = express()
  const allowedOrigins = new Set([origin])
  const localOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173']
  if (!production && localOrigins.includes(origin)) {
    localOrigins.forEach((value) => allowedOrigins.add(value))
  }
  const cookieName = production ? '__Host-session' : 'session'
  const cookieOptions = {
    httpOnly: true,
    secure: production,
    sameSite: 'strict',
    path: '/',
  }
  // Missing accounts still perform the same expensive password check.
  const dummyHash = await hashPassword(randomBytes(32).toString('hex'))
  app.disable('x-powered-by')
  app.use(helmet())
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use('/api', (req, res, next) => {
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      (req.get('X-Requested-With') !== 'expense-tracker' ||
        (req.get('Origin') && !allowedOrigins.has(req.get('Origin'))))
    ) {
      return res.status(403).json({ error: 'This request is not allowed.' })
    }
    next()
  })
  app.use(express.json({ limit: '16kb' }))
  app.use(cookieParser())
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too many requests. Please try again shortly.' },
    }),
  )
  app.use(
    '/api/auth',
    rateLimit({
      windowMs: 15 * 60_000,
      limit: authLimit,
      skip: (req) => req.method === 'GET' || req.path === '/logout',
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: {
        error: 'Too many sign-in attempts. Please try again in 15 minutes.',
      },
    }),
  )

  function endSession(req) {
    const token = req.cookies[cookieName]
    if (typeof token === 'string')
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(
        hashToken(token),
      )
  }

  function startSession(req, res, userId) {
    endSession(req)
    const token = randomBytes(32).toString('hex')
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now())
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(
      hashToken(token),
      userId,
      now() + sessionDuration,
    )
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionDuration })
  }

  function requireUser(req, res, next) {
    const token = req.cookies[cookieName]
    const user =
      typeof token === 'string' && token.length === 64
        ? db
            .prepare(
              `SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id
          WHERE token_hash = ? AND expires_at > ?`,
            )
            .get(hashToken(token), now())
        : null
    if (!user) {
      res.clearCookie(cookieName, cookieOptions)
      return res.status(401).json({ error: 'Please sign in to continue.' })
    }
    req.user = user
    next()
  }

  app.post('/api/auth/register', async (req, res) => {
    const error = validateCredentials(req.body)
    if (error) return res.status(400).json({ error })
    const email = req.body.email.trim().toLowerCase()
    const passwordHash = await hashPassword(req.body.password)
    const user = { id: randomUUID(), email }
    const result = db
      .prepare(
        'INSERT INTO users VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
      )
      .run(user.id, email, passwordHash, now())
    if (!result.changes)
      return res.status(409).json({
        error: 'An account with this email already exists. Try signing in.',
      })
    startSession(req, res, user.id)
    res.status(201).json({ user })
  })

  app.post('/api/auth/login', async (req, res) => {
    const error = validateCredentials(req.body)
    if (error) return res.status(400).json({ error })
    const user = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(req.body.email.trim().toLowerCase())
    const valid = await verifyPassword(
      req.body.password,
      user?.password_hash ?? dummyHash,
    )
    if (!valid || !user)
      return res.status(401).json({ error: 'Email or password is incorrect.' })
    startSession(req, res, user.id)
    res.json({ user: { id: user.id, email: user.email } })
  })

  app.get('/api/auth/me', requireUser, (req, res) =>
    res.json({ user: req.user }),
  )
  app.post('/api/auth/logout', (req, res) => {
    endSession(req)
    res.clearCookie(cookieName, cookieOptions)
    res.status(204).end()
  })

  app.use('/api/transactions', requireUser)
  app.get('/api/transactions', (req, res) => {
    const {
      type = 'all',
      category = 'all',
      page = '1',
      pageSize = '20',
    } = req.query
    if (
      !['all', ...transactionTypes].includes(type) ||
      !['all', 'Income', ...expenseCategories].includes(category) ||
      typeof page !== 'string' ||
      !/^[1-9]\d{0,6}$/.test(page) ||
      typeof pageSize !== 'string' ||
      !/^[1-9]\d{0,2}$/.test(pageSize) ||
      Number(pageSize) > 100
    ) {
      return res.status(400).json({
        error: 'Choose valid filters and a page size between 1 and 100.',
      })
    }
    const conditions = ['user_id = ?']
    const values = [req.user.id]
    if (type !== 'all') {
      conditions.push('type = ?')
      values.push(type)
    }
    if (category !== 'all') {
      conditions.push('category = ?')
      values.push(category)
    }
    const where = conditions.join(' AND ')
    const total = db
      .prepare(`SELECT COUNT(*) AS count FROM transactions WHERE ${where}`)
      .get(...values).count
    const totals = db
      .prepare(
        `SELECT COUNT(*) AS count,
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS expenses
      FROM transactions WHERE user_id = ?`,
      )
      .get(req.user.id)
    const currentPage = Math.min(
      Number(page),
      Math.max(1, Math.ceil(total / Number(pageSize))),
    )
    const transactions = db
      .prepare(
        `SELECT ${columns} FROM transactions WHERE ${where}
      ORDER BY date DESC, created_at DESC, id DESC LIMIT ? OFFSET ?`,
      )
      .all(...values, Number(pageSize), (currentPage - 1) * Number(pageSize))
      .map(toTransaction)
    res.json({
      transactions,
      total,
      page: currentPage,
      pageSize: Number(pageSize),
      summary: {
        count: totals.count,
        income: totals.income / 100,
        expenses: totals.expenses / 100,
        balance: (totals.income - totals.expenses) / 100,
      },
    })
  })

  app.post('/api/transactions', (req, res) => {
    const error = validateTransaction(req.body)
    if (error) return res.status(400).json({ error })
    const { description, amount, type, category, date } = req.body
    const id = randomUUID()
    db.prepare('INSERT INTO transactions VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      id,
      req.user.id,
      description.trim(),
      Math.round(amount * 100),
      type,
      category,
      date,
      now(),
    )
    res.status(201).json({
      transaction: toTransaction(
        db
          .prepare(
            `SELECT ${columns} FROM transactions WHERE id = ? AND user_id = ?`,
          )
          .get(id, req.user.id),
      ),
    })
  })

  app.put('/api/transactions/:id', (req, res) => {
    const error = validateTransaction(req.body)
    if (error) return res.status(400).json({ error })
    const { description, amount, type, category, date } = req.body
    const result = db
      .prepare(
        `UPDATE transactions SET description = ?, amount_cents = ?, type = ?, category = ?, date = ?
      WHERE id = ? AND user_id = ?`,
      )
      .run(
        description.trim(),
        Math.round(amount * 100),
        type,
        category,
        date,
        req.params.id,
        req.user.id,
      )
    if (!result.changes)
      return res.status(404).json({ error: 'Transaction not found.' })
    res.json({
      transaction: toTransaction(
        db
          .prepare(
            `SELECT ${columns} FROM transactions WHERE id = ? AND user_id = ?`,
          )
          .get(req.params.id, req.user.id),
      ),
    })
  })

  app.delete('/api/transactions/:id', (req, res) => {
    const result = db
      .prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.user.id)
    if (!result.changes)
      return res.status(404).json({ error: 'Transaction not found.' })
    res.status(204).end()
  })

  app.use('/api', (_req, res) =>
    res.status(404).json({ error: 'Endpoint not found.' }),
  )
  if (staticDir) {
    app.use(express.static(staticDir))
    app.get('/{*path}', (_req, res) =>
      res.sendFile(resolve(staticDir, 'index.html')),
    )
  }
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed')
      return res.status(400).json({ error: 'Send valid JSON.' })
    if (error.type === 'entity.too.large')
      return res.status(413).json({ error: 'This request is too large.' })
    console.error('API request failed:', error.message)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  })
  return app
}
