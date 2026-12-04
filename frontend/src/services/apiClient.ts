import type { ApiErrorResponse, ApiValidationIssue } from '../types/api'

export const AUTH_UNAUTHORIZED_EVENT = 'taxreconcile:unauthorized'

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null
  return (
    localStorage.getItem('token') ||
    localStorage.getItem('access_token') ||
    sessionStorage.getItem('token') ||
    sessionStorage.getItem('access_token')
  )
}

export function setStoredToken(token: string): void {
  if (typeof window === 'undefined') return
  localStorage.setItem('token', token)
  localStorage.removeItem('access_token')
  sessionStorage.removeItem('token')
  sessionStorage.removeItem('access_token')
}

export function clearStoredToken(): void {
  if (typeof window === 'undefined') return
  localStorage.removeItem('token')
  localStorage.removeItem('access_token')
  sessionStorage.removeItem('token')
  sessionStorage.removeItem('access_token')
}

export class ApiError extends Error {
  readonly statusCode: number | null
  readonly responseBody?: unknown

  constructor(
    message: string,
    statusCode: number | null,
    responseBody?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.responseBody = responseBody
  }
}

function getApiBaseUrl(): string {
  const configuredUrl = import.meta.env.VITE_API_BASE_URL?.trim()
  if (!configuredUrl) {
    if (import.meta.env.DEV) return 'http://127.0.0.1:8000'
    throw new ApiError('VITE_API_BASE_URL must be set to the deployed backend URL.', null)
  }

  const baseUrl = /^[a-z][a-z\d+.-]*:\/\//i.test(configuredUrl)
    ? configuredUrl
    : `https://${configuredUrl}`
  return baseUrl.replace(/\/+$/, '')
}

export function getApiUrl(path: string): string {
  return import.meta.env.DEV ? path : `${getApiBaseUrl()}${path}`
}

function isValidationIssue(value: unknown): value is ApiValidationIssue {
  return (
    typeof value === 'object' &&
    value !== null &&
    'msg' in value &&
    typeof value.msg === 'string'
  )
}

function getErrorMessage(body: unknown, statusCode: number): string {
  if (typeof body === 'object' && body !== null && 'detail' in body) {
    const detail = (body as ApiErrorResponse).detail

    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      const messages = detail.filter(isValidationIssue).map((issue) => issue.msg)
      if (messages.length > 0) return messages.join(' ')
    }
  }

  return `The backend request failed with status ${statusCode}.`
}

export async function requestJson<TResponse>(
  path: string,
  options: RequestInit = {},
): Promise<TResponse> {
  const requestUrl = getApiUrl(path)
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')

  const token = getStoredToken()

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let response: Response

  try {
    response = await fetch(requestUrl, { ...options, headers })
  } catch (error) {
    throw new ApiError(
      'Unable to reach the backend. Check VITE_API_BASE_URL and the server status.',
      null,
      error,
    )
  }

  const responseBody: unknown = await response.json().catch(() => undefined)

  if (!response.ok) {
    if (
      response.status === 401 &&
      !path.startsWith('/api/auth/login') &&
      !path.startsWith('/api/auth/register') &&
      !path.startsWith('/api/auth/logout') &&
      typeof window !== 'undefined'
    ) {
      clearStoredToken()
      window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT))
    }

    throw new ApiError(
      getErrorMessage(responseBody, response.status),
      response.status,
      responseBody,
    )
  }

  return responseBody as TResponse
}
