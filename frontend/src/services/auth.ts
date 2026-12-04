import { clearStoredToken, getStoredToken, requestJson, setStoredToken } from './apiClient'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: string
}

export interface ManagedUser extends AuthUser {
  is_active: boolean
  created_at?: string | null
}

interface SignUpApiResponse extends AuthUser {
  access_token?: string
  token_type?: string
}

export async function loginUser(email: string, password: string): Promise<string> {
  const result = await requestJson<{ access_token: string; token_type: string }>('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  setStoredToken(result.access_token)
  return result.access_token
}

export async function registerUser(name: string, email: string, password: string): Promise<AuthUser> {
  const result = await requestJson<SignUpApiResponse>('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  })

  if (result.access_token) {
    setStoredToken(result.access_token)
  } else {
    await loginUser(email, password)
  }

  return {
    id: result.id,
    name: result.name,
    email: result.email,
    role: result.role,
  }
}

export async function getCurrentUser(): Promise<AuthUser> {
  return requestJson<AuthUser>('/api/auth/me')
}

export async function logoutUser(): Promise<void> {
  const token = getStoredToken()
  try {
    if (token) {
      await requestJson<{ message: string }>('/api/auth/logout', {
        method: 'POST',
      })
    }
  } catch {
    // Ignore backend revocation failure if token already expired or server unreachable;
    // client session must still always be cleared.
  } finally {
    clearStoredToken()
  }
}

export function listManagedUsers(): Promise<ManagedUser[]> {
  return requestJson<ManagedUser[]>('/api/auth/users')
}

export function updateUserActivation(userId: string, isActive: boolean): Promise<ManagedUser> {
  return requestJson<ManagedUser>(`/api/auth/users/${userId}/activation`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ is_active: isActive }),
  })
}
