import { fileURLToPath } from 'node:url'
import { openDatabase } from './database.js'
import { createApp } from './app.js'

const production = process.env.NODE_ENV === 'production'
const origin = process.env.APP_ORIGIN || 'http://localhost:5173'
if (
  production &&
  (!process.env.APP_ORIGIN || new URL(origin).protocol !== 'https:')
) {
  throw new Error('Set APP_ORIGIN to your public HTTPS address in production.')
}
const db = openDatabase(process.env.DATABASE_PATH || 'data/expenses.sqlite')
const app = await createApp({
  db,
  production,
  origin,
  staticDir: fileURLToPath(new URL('../dist', import.meta.url)),
})
const server = app.listen(
  Number(process.env.PORT || 3001),
  process.env.HOST || '127.0.0.1',
  () => {
    console.log(
      `Expense Tracker API listening on port ${server.address().port}`,
    )
  },
)

function shutdown() {
  server.close(() => {
    db.close()
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 10_000).unref()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
