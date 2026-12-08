import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'

afterEach(() => vi.unstubAllGlobals())

describe('API requests', () => {
  it('uses same-origin cookies and the CSRF header for writes', async () => {
    const fetch = vi.fn().mockResolvedValue({ status: 204 })
    vi.stubGlobal('fetch', fetch)
    expect(await api('/auth/logout', { method: 'POST' })).toBeNull()
    expect(fetch).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: '{}',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'expense-tracker',
        },
      }),
    )
  })

  it('preserves error status for session handling', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({
          status: 401,
          ok: false,
          json: async () => ({ error: 'Please sign in.' }),
        }),
    )
    await expect(api('/auth/me')).rejects.toMatchObject({
      status: 401,
      message: 'Please sign in.',
    })
  })

  it('handles offline connections and non-JSON server errors', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({
        status: 502,
        ok: false,
        json: async () => {
          throw new Error('HTML response')
        },
      })
    vi.stubGlobal('fetch', fetch)
    await expect(api('/auth/me')).rejects.toThrow('Could not reach the server.')
    await expect(api('/auth/me')).rejects.toMatchObject({
      status: 502,
      message: 'Something went wrong. Please try again.',
    })
  })

  it('passes cancellation through without turning it into a connection error', async () => {
    const controller = new AbortController()
    const error = new DOMException('Aborted', 'AbortError')
    const fetch = vi.fn().mockRejectedValue(error)
    vi.stubGlobal('fetch', fetch)
    await expect(api('/auth/me', { signal: controller.signal })).rejects.toBe(
      error,
    )
    expect(fetch).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ signal: controller.signal }),
    )
  })
})
