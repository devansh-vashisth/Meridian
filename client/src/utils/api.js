export const TOKEN_KEY = 'focusclock_auth_token'
const API_BASE = '/api/v1'

let unauthorizedHandler = null

export class ApiError extends Error {
  constructor(message, status = 500, data = null) {
    super(message || 'Request failed')
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

export function getAuthToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token)
    } else {
      window.localStorage.removeItem(TOKEN_KEY)
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function clearAuthToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Ignore
  }
}

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null
    }
  }
}

function buildUrl(path) {
  if (!path) return API_BASE
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  if (path.startsWith('/api/')) return path
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`
}

async function request(method, path, body, options = {}) {
  const url = buildUrl(path)
  const token = options.token !== undefined ? options.token : getAuthToken()
  const headers = {
    Accept: 'application/json',
    ...(options.headers || {}),
  }

  if (body !== undefined && body !== null && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response
  try {
    response = await fetch(url, {
      method,
      headers,
      body:
        body === undefined || body === null
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
      signal: options.signal,
    })
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new ApiError(
      'Unable to reach the FocusClock server. Check your connection and try again.',
      0,
      null
    )
  }

  const contentType = response.headers.get('content-type') || ''
  let payload = null
  if (response.status !== 204) {
    if (contentType.includes('application/json')) {
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
    } else {
      try {
        const text = await response.text()
        payload = text ? { message: text } : null
      } catch {
        payload = null
      }
    }
  }

  if (!response.ok || (payload && payload.success === false)) {
    const message =
      payload?.message ||
      payload?.error ||
      (response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : `Request failed with status ${response.status}`)

    const isAuthCredentialRoute =
      path.includes('/auth/login') || path.includes('/auth/register')

    if (
      response.status === 401 &&
      !options.skipUnauthorizedHandler &&
      !isAuthCredentialRoute &&
      token &&
      typeof unauthorizedHandler === 'function'
    ) {
      try {
        unauthorizedHandler()
      } catch {
        // Never mask the original API error
      }
    }

    throw new ApiError(message, response.status, payload)
  }

  if (payload && typeof payload === 'object' && 'data' in payload && payload.success === true) {
    return payload.data
  }

  return payload
}

export const api = {
  get: (path, options) => request('GET', path, undefined, options),
  post: (path, body, options) => request('POST', path, body, options),
  patch: (path, body, options) => request('PATCH', path, body, options),
  put: (path, body, options) => request('PUT', path, body, options),
  delete: (path, options) => request('DELETE', path, undefined, options),
  request,
  getToken: getAuthToken,
  setToken: setAuthToken,
  clearToken: clearAuthToken,
  onUnauthorized: registerUnauthorizedHandler,
}

export default api
