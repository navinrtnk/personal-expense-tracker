import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const deriveKey = promisify(scrypt)
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
export const sessionDuration = 7 * 24 * 60 * 60 * 1000

export async function hashPassword(
  password,
  salt = randomBytes(16).toString('hex'),
) {
  const hash = await deriveKey(password, salt, 64, options)
  return `${salt}:${hash.toString('hex')}`
}

export async function verifyPassword(password, stored) {
  const [salt, expected] = stored.split(':')
  const actual = (await hashPassword(password, salt)).split(':')[1]
  return timingSafeEqual(
    Buffer.from(actual, 'hex'),
    Buffer.from(expected, 'hex'),
  )
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

export function validateCredentials(body) {
  if (
    !body ||
    typeof body.email !== 'string' ||
    typeof body.password !== 'string'
  ) {
    return 'Enter your email and password.'
  }
  if (
    body.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
  ) {
    return 'Enter a valid email address.'
  }
  if (body.password.length < 12 || body.password.length > 128) {
    return 'Use a password between 12 and 128 characters.'
  }
  return null
}
