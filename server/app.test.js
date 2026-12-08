// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from './app.js'
import { openDatabase } from './database.js'
import { sessionDuration } from './auth.js'

const credentials = {
  email: 'alex@example.com',
  password: 'a long test password',
}
const expense = {
  description: 'Groceries',
  amount: 42.15,
  type: 'expense',
  category: 'Food',
  date: '2026-12-07',
}
const origin = 'http://localhost:5173'
const write = (req) =>
  req.set('X-Requested-With', 'expense-tracker').set('Origin', origin)
let db, app, clock

beforeEach(async () => {
  clock = Date.now()
  db = openDatabase()
  app = await createApp({ db, now: () => clock })
})
afterEach(() => db.close())

async function register(email = credentials.email) {
  const agent = request.agent(app)
  const response = await write(agent.post('/api/auth/register'))
    .send({ ...credentials, email })
    .expect(201)
  return { agent, response }
}

describe('accounts and sessions', () => {
  it('accepts both local development addresses but keeps production origins strict', async () => {
    await request(app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'expense-tracker')
      .set('Origin', 'http://127.0.0.1:5173')
      .send(credentials)
      .expect(201)
    app = await createApp({
      db,
      production: true,
      origin: 'https://expenses.example.com',
    })
    await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'expense-tracker')
      .set('Origin', 'http://127.0.0.1:5173')
      .send(credentials)
      .expect(403)
  })

  it('registers, hashes credentials, restores a session, and revokes it on logout', async () => {
    const { agent, response } = await register(' Alex@Example.com ')
    expect(response.body.user.email).toBe(credentials.email)
    expect(response.body.user.password_hash).toBeUndefined()
    const stored = db.prepare('SELECT * FROM users').get()
    expect(stored.password_hash).not.toContain(credentials.password)
    const cookie = response.headers['set-cookie'][0]
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Strict')
    const token = cookie.split(';')[0].split('=')[1]
    expect(
      db.prepare('SELECT token_hash FROM sessions').get().token_hash,
    ).not.toBe(token)
    await agent.get('/api/auth/me').expect(200, { user: response.body.user })
    expect((await agent.get('/api/auth/me')).headers['cache-control']).toBe(
      'no-store',
    )
    await write(agent.post('/api/auth/logout')).send({}).expect(204)
    await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookie.split(';')[0])
      .expect(401)
  })

  it('signs in case-insensitively, rotates sessions, and rejects wrong or unknown credentials', async () => {
    const { agent, response } = await register()
    const oldCookie = response.headers['set-cookie'][0].split(';')[0]
    await write(agent.post('/api/auth/login'))
      .send({ ...credentials, email: 'ALEX@EXAMPLE.COM' })
      .expect(200)
    await request(app).get('/api/auth/me').set('Cookie', oldCookie).expect(401)
    const wrong = await write(request(app).post('/api/auth/login'))
      .send({ ...credentials, password: 'another wrong password' })
      .expect(401)
    const unknown = await write(request(app).post('/api/auth/login'))
      .send({ ...credentials, email: 'unknown@example.com' })
      .expect(401)
    expect(wrong.body).toEqual(unknown.body)
    await write(request(app).post('/api/auth/register'))
      .send(credentials)
      .expect(409)
  })

  it.each([
    null,
    {},
    { ...credentials, email: 'invalid' },
    { ...credentials, password: 'short' },
    { ...credentials, password: 'x'.repeat(129) },
  ])('rejects invalid credentials: %j', async (body) => {
    await write(request(app).post('/api/auth/register')).send(body).expect(400)
    expect(db.prepare('SELECT COUNT(*) AS count FROM users').get().count).toBe(
      0,
    )
  })

  it('expires sessions and sets secure production cookies', async () => {
    const { agent } = await register()
    clock += sessionDuration + 1
    await agent.get('/api/auth/me').expect(401)
    app = await createApp({
      db,
      production: true,
      origin: 'https://expenses.example.com',
    })
    const response = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'expense-tracker')
      .set('Origin', 'https://expenses.example.com')
      .send(credentials)
      .expect(200)
    expect(response.headers['set-cookie'][0]).toMatch(
      /^__Host-session=.*; Path=\/;.*HttpOnly; Secure; SameSite=Strict/,
    )
  })

  it('rejects cross-origin writes and malformed JSON, and limits authentication attempts', async () => {
    await request(app).post('/api/auth/register').send(credentials).expect(403)
    await request(app)
      .post('/api/auth/register')
      .set('X-Requested-With', 'expense-tracker')
      .set('Origin', 'https://other.example.com')
      .send(credentials)
      .expect(403)
    await write(request(app).post('/api/auth/register'))
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400)
    app = await createApp({ db, authLimit: 2 })
    for (let i = 0; i < 2; i++)
      await write(request(app).post('/api/auth/login'))
        .send(credentials)
        .expect(401)
    await write(request(app).post('/api/auth/login'))
      .send(credentials)
      .expect(429)
  })
})

describe('private transactions', () => {
  it('requires authentication for every transaction operation', async () => {
    await request(app).get('/api/transactions').expect(401)
    await write(request(app).post('/api/transactions'))
      .send(expense)
      .expect(401)
    await write(request(app).put('/api/transactions/missing'))
      .send(expense)
      .expect(401)
    await write(request(app).delete('/api/transactions/missing')).expect(401)
  })

  it('isolates accounts for listing, summaries, edits, and deletion', async () => {
    const { agent: owner } = await register()
    const { agent: other } = await register('other@example.com')
    const {
      body: { transaction },
    } = await write(owner.post('/api/transactions')).send(expense).expect(201)
    const empty = await other.get('/api/transactions').expect(200)
    expect(empty.body).toMatchObject({
      transactions: [],
      total: 0,
      summary: { count: 0, income: 0, expenses: 0, balance: 0 },
    })
    await write(other.put(`/api/transactions/${transaction.id}`))
      .send({ ...expense, amount: 1 })
      .expect(404)
    await write(other.delete(`/api/transactions/${transaction.id}`)).expect(404)
    const own = await owner.get('/api/transactions').expect(200)
    expect(own.body.transactions).toEqual([transaction])
    expect(own.body.summary.expenses).toBe(42.15)
  })

  it('creates, edits, and deletes entries using exact cents and server-generated ownership', async () => {
    const { agent } = await register()
    const {
      body: { transaction },
    } = await write(agent.post('/api/transactions'))
      .send({
        ...expense,
        amount: 0.1,
        user_id: 'someone-else',
        id: 'injected',
      })
      .expect(201)
    expect(transaction.id).not.toBe('injected')
    await write(agent.post('/api/transactions'))
      .send({ ...expense, amount: 0.2 })
      .expect(201)
    expect((await agent.get('/api/transactions')).body.summary.expenses).toBe(
      0.3,
    )
    await write(agent.put(`/api/transactions/${transaction.id}`))
      .send({ ...expense, description: ' Updated ', amount: 1.01 })
      .expect(200)
    const updated = (await agent.get('/api/transactions')).body
    expect(updated.summary.expenses).toBe(1.21)
    expect(
      updated.transactions.find((row) => row.id === transaction.id).description,
    ).toBe('Updated')
    await write(agent.delete(`/api/transactions/${transaction.id}`)).expect(204)
    await write(agent.delete(`/api/transactions/${transaction.id}`)).expect(404)
    expect((await agent.get('/api/transactions')).body.summary.expenses).toBe(
      0.2,
    )
  })

  it.each([
    { amount: 0 },
    { amount: -1 },
    { amount: '42' },
    { amount: 0.001 },
    { amount: 1_000_000_001 },
    { description: ' ' },
    { description: 'x'.repeat(201) },
    { date: '2026-02-30' },
    { date: '' },
    { type: 'transfer' },
    { category: 'Income' },
    { type: 'income', category: 'Food' },
  ])('validates create and update requests: %j', async (invalid) => {
    const { agent } = await register()
    const {
      body: { transaction },
    } = await write(agent.post('/api/transactions')).send(expense).expect(201)
    await write(agent.post('/api/transactions'))
      .send({ ...expense, ...invalid })
      .expect(400)
    await write(agent.put(`/api/transactions/${transaction.id}`))
      .send({ ...expense, ...invalid })
      .expect(400)
    expect((await agent.get('/api/transactions')).body.transactions).toEqual([
      transaction,
    ])
  })

  it('paginates deterministically, combines filters, and keeps summary totals independent', async () => {
    const { agent } = await register()
    for (const row of [
      expense,
      { ...expense, description: 'Rent', category: 'Housing', amount: 100 },
      {
        ...expense,
        description: 'Pay',
        type: 'income',
        category: 'Income',
        amount: 500,
      },
    ]) {
      await write(agent.post('/api/transactions')).send(row).expect(201)
    }
    const first = (await agent.get('/api/transactions?pageSize=1')).body
    const second = (await agent.get('/api/transactions?pageSize=1&page=2')).body
    expect(first.total).toBe(3)
    expect(first.transactions[0].id).not.toBe(second.transactions[0].id)
    const filtered = (
      await agent.get('/api/transactions?type=expense&category=Housing')
    ).body
    expect(filtered.transactions.map((row) => row.description)).toEqual([
      'Rent',
    ])
    expect(filtered.summary).toEqual({
      count: 3,
      income: 500,
      expenses: 142.15,
      balance: 357.85,
    })
    expect(filtered.total).toBe(1)
    expect((await agent.get('/api/transactions?page=999')).body.page).toBe(1)
    for (const query of [
      'page=0',
      'page=1.5',
      'pageSize=101',
      'type=invalid',
      'category=invalid',
      'type=income&type=expense',
    ]) {
      await agent.get(`/api/transactions?${query}`).expect(400)
    }
  })

  it('keeps accounts, sessions, and transactions after reopening the database', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'expense-tracker-'))
    try {
      db.close()
      const filename = join(directory, 'test.sqlite')
      db = openDatabase(filename)
      app = await createApp({ db })
      const { agent, response } = await register()
      await write(agent.post('/api/transactions')).send(expense).expect(201)
      db.close()
      db = openDatabase(filename)
      app = await createApp({ db })
      const restored = await request(app)
        .get('/api/transactions')
        .set('Cookie', response.headers['set-cookie'][0].split(';')[0])
        .expect(200)
      expect(restored.body.transactions[0]).toMatchObject(expense)
      expect(db.prepare('PRAGMA user_version').get().user_version).toBe(1)
    } finally {
      db.close()
      db = openDatabase()
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
