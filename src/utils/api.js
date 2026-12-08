export async function api(path, { method = 'GET', body, signal } = {}) {
  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      signal,
      headers:
        method === 'GET'
          ? {}
          : {
              'Content-Type': 'application/json',
              'X-Requested-With': 'expense-tracker',
            },
      ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(
      'Could not reach the server. Check your connection and try again.',
    )
  }
  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const error = new Error(
      data?.error || 'Something went wrong. Please try again.',
    )
    error.status = response.status
    throw error
  }
  return data
}
