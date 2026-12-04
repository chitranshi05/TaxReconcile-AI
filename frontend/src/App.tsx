import { useCallback, useEffect, useState } from 'react'
import './App.css'
import { SUPPORTED_UPLOAD_LABELS } from './constants/fileFormats'

import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'

import { AuthPage, type AuthMode } from './pages/AuthPage'
import { DashboardPage } from './pages/DashboardPage'
import { DocumentsPage } from './pages/DocumentsPage'
import { TransactionsPage } from './pages/TransactionsPage'
import { ReconciliationPage } from './pages/ReconciliationPage'
import { AnomaliesPage } from './pages/AnomaliesPage'
import { ReportsPage } from './pages/ReportsPage'

import { AUTH_UNAUTHORIZED_EVENT, clearStoredToken, getStoredToken } from './services/apiClient'
import { getHealth } from './services/backend'
import { getCurrentUser, logoutUser, type AuthUser } from './services/auth'
import type { HealthResponse } from './types/api'

type PageId =
  | 'dashboard'
  | 'documents'
  | 'transactions'
  | 'reconciliation'
  | 'anomalies'
  | 'reports'
  | 'settings'

type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated'

const PAGE_META: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Executive Dashboard',
    subtitle: 'Institutional overview of multi-source reconciliations',
  },
  documents: {
    title: 'Statement Intake Registry',
    subtitle: 'Catalog, inspect column mapping, and normalize financial files',
  },
  transactions: {
    title: 'Financial General Ledger',
    subtitle: 'Normalized tabular transaction journals with debit & credit precision',
  },
  reconciliation: {
    title: 'Multi-Source Reconciliation',
    subtitle: 'Cross-match external bank statements against accounting books',
  },
  anomalies: {
    title: 'Statutory Tax & Anomaly Surveillance',
    subtitle: 'IQR outlier detection and Indian Income Tax compliance validation',
  },
  reports: {
    title: 'Archival Reports & Exports',
    subtitle: `${SUPPORTED_UPLOAD_LABELS} financial statements`,
  },
  settings: {
    title: 'System & Institutional Settings',
    subtitle: 'Cryptographic credentials, MongoDB indexes, and environment configuration',
  },
}

const VALID_PAGES = new Set<PageId>([
  'dashboard',
  'documents',
  'transactions',
  'reconciliation',
  'anomalies',
  'reports',
  'settings',
])

function normalizePathname(pathname: string): string {
  const cleaned = pathname.replace(/\/+$/, '')
  return cleaned || '/'
}

function getAuthModeFromPath(pathname: string): AuthMode {
  return normalizePathname(pathname) === '/signup' ? 'SIGNUP' : 'LOGIN'
}

function getPageFromPath(pathname: string): PageId | null {
  const normalized = normalizePathname(pathname)
  if (normalized === '/' || normalized === '/login' || normalized === '/signup') {
    return null
  }
  const candidate = normalized.slice(1) as PageId
  return VALID_PAGES.has(candidate) ? candidate : null
}

function updateBrowserPath(path: string, replace = false): void {
  if (typeof window === 'undefined') return
  const normalizedCurrent = normalizePathname(window.location.pathname)
  const normalizedTarget = normalizePathname(path)
  if (normalizedCurrent === normalizedTarget) return
  if (replace) {
    window.history.replaceState(null, '', normalizedTarget)
  } else {
    window.history.pushState(null, '', normalizedTarget)
  }
}

function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus>(() =>
    getStoredToken() ? 'checking' : 'unauthenticated',
  )
  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    getAuthModeFromPath(window.location.pathname),
  )
  const [authNotice, setAuthNotice] = useState('')
  const [activePage, setActivePage] = useState<PageId>(
    () => getPageFromPath(window.location.pathname) ?? 'dashboard',
  )
  const [health, setHealth] = useState<HealthResponse['status'] | 'loading'>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'light'
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('theme', theme)
  }, [theme])

  function toggleTheme() {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  const checkHealth = useCallback(() => {
    setHealth('loading')
    getHealth()
      .then((res) => setHealth(res.status))
      .catch(() => setHealth('unhealthy'))
  }, [])

  const forceToLogin = useCallback((notice = '') => {
    clearStoredToken()
    setUser(null)
    setSelectedDocId(null)
    setActivePage('dashboard')
    setAuthMode('LOGIN')
    setAuthNotice(notice)
    setAuthStatus('unauthenticated')
    updateBrowserPath('/login', true)
  }, [])

  // Validate stored token once on startup before revealing any protected routes.
  useEffect(() => {
    let active = true
    const token = getStoredToken()

    if (!token) {
      const requestedPage = getPageFromPath(window.location.pathname)
      if (requestedPage) {
        updateBrowserPath('/login', true)
      }
      setAuthStatus('unauthenticated')
      return
    }

    getCurrentUser()
      .then((authenticatedUser) => {
        if (!active) return
        setUser(authenticatedUser)
        setAuthStatus('authenticated')
        setAuthNotice('')

        const currentPage = getPageFromPath(window.location.pathname)
        const targetPage = currentPage ?? 'dashboard'
        setActivePage(targetPage)
        updateBrowserPath(`/${targetPage}`, true)
      })
      .catch(() => {
        if (!active) return
        forceToLogin('Your session expired or is no longer valid. Please log in again.')
      })

    return () => {
      active = false
    }
  }, [forceToLogin])

  // Check backend health when authenticated (and refresh on demand).
  useEffect(() => {
    if (authStatus === 'authenticated') {
      checkHealth()
    }
  }, [authStatus, checkHealth])

  // Global 401 listener: immediately end session if backend rejects a token.
  useEffect(() => {
    function handleUnauthorized() {
      forceToLogin('Your session has expired. Please log in again.')
    }
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized)
    return () => {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized)
    }
  }, [forceToLogin])

  // Browser back/forward synchronization & URL route protection.
  useEffect(() => {
    function handlePopState() {
      const path = normalizePathname(window.location.pathname)
      if (authStatus === 'authenticated') {
        const page = getPageFromPath(path)
        if (page) {
          setActivePage(page)
        } else {
          setActivePage('dashboard')
          updateBrowserPath('/dashboard', true)
        }
      } else if (authStatus === 'unauthenticated') {
        if (path === '/signup') {
          setAuthMode('SIGNUP')
        } else {
          setAuthMode('LOGIN')
          if (path !== '/' && path !== '/login') {
            updateBrowserPath('/login', true)
          }
        }
      }
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [authStatus])

  function navigateToPage(page: string) {
    if (authStatus !== 'authenticated') {
      forceToLogin()
      return
    }
    const target = VALID_PAGES.has(page as PageId) ? (page as PageId) : 'dashboard'
    setActivePage(target)
    updateBrowserPath(`/${target}`)
  }

  function handleAuthenticated(authenticatedUser: AuthUser) {
    setUser(authenticatedUser)
    setAuthNotice('')
    setSelectedDocId(null)
    setActivePage('dashboard')
    setAuthStatus('authenticated')
    updateBrowserPath('/dashboard', true)
  }

  async function handleLogout() {
    await logoutUser()
    setUser(null)
    setSelectedDocId(null)
    setActivePage('dashboard')
    setAuthMode('LOGIN')
    setAuthNotice('')
    setAuthStatus('unauthenticated')
    updateBrowserPath('/login', true)
  }

  function handleAuthModeChange(nextMode: AuthMode) {
    setAuthMode(nextMode)
    setAuthNotice('')
    updateBrowserPath(nextMode === 'SIGNUP' ? '/signup' : '/login')
  }

  // Prevent flashing the dashboard while verifying an existing session token.
  if (authStatus === 'checking') {
    return (
      <div className="auth-loading-screen" role="status" aria-live="polite">
        <div className="auth-loading-card">
          <div className="auth-loading-title">TaxReconcile AI</div>
          <div className="auth-loading-sub">Verifying Authorized Session…</div>
        </div>
      </div>
    )
  }

  // Unauthenticated route gate: always show the dedicated split-screen login/sign-up page.
  if (authStatus !== 'authenticated' || !user) {
    return (
      <AuthPage
        initialMode={authMode}
        onModeChange={handleAuthModeChange}
        onAuthenticated={handleAuthenticated}
        theme={theme}
        onToggleTheme={toggleTheme}
        sessionMessage={authNotice}
      />
    )
  }

  const { title, subtitle } = PAGE_META[activePage]

  function renderPage() {
    switch (activePage) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={navigateToPage}
            onUpload={() => navigateToPage('documents')}
            onSelectDocumentForTransactions={(id) => setSelectedDocId(id)}
          />
        )
      case 'documents':
        return (
          <DocumentsPage
            onNavigate={navigateToPage}
            onSelectDocumentForTransactions={(id) => setSelectedDocId(id)}
          />
        )
      case 'transactions':
        return <TransactionsPage initialDocumentId={selectedDocId} />
      case 'reconciliation':
        return <ReconciliationPage />
      case 'anomalies':
        return <AnomaliesPage />
      case 'reports':
        return <ReportsPage />
      case 'settings':
        return (
          <div className="paper-panel">
            <div className="panel-header">
              <div className="panel-title-group">
                <h2 className="panel-title">Institutional Ledger Settings</h2>
                <span className="panel-subtitle">Current session &amp; connected architecture</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ padding: '14px', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
                <div className="kpi-label">Active Operator</div>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>{user?.name}</div>
                <div className="mono-cell" style={{ fontSize: '12px' }}>
                  {user ? `${user.email} (${user.role})` : ''}
                </div>
              </div>

              <div style={{ padding: '14px', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
                <div className="kpi-label">Daemon Endpoints</div>
                <div style={{ fontSize: '13px' }}>Backend: <code>http://localhost:8000</code></div>
                <div style={{ fontSize: '13px' }}>Database: <code>mongodb://localhost:27017</code> (Database: <code>tax_reconcile_ai</code>)</div>
                <div style={{ fontSize: '13px' }}>Statutory Rules: <code>Income Tax Act (India) — FY 2023-24, 2024-25, 2025-26</code></div>
              </div>

              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={handleLogout}>
                  Logout / Switch Account
                </button>
              </div>
            </div>
          </div>
        )
      default:
        return null
    }
  }

  return (
    <div className="app-shell" key={user.id}>
      <Sidebar
        activePage={activePage}
        onNavigate={navigateToPage}
        userName={user.name}
        userRole={user.role}
        userEmail={user.email}
        onLogout={handleLogout}
      />

      <TopBar
        pageTitle={title}
        pageSubtitle={subtitle}
        health={health}
        onRefreshHealth={checkHealth}
        onLogout={handleLogout}
        userName={user.name}
        isAuthenticated
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="main-content">
        <div className="content-container">{renderPage()}</div>
      </main>
    </div>
  )
}

export default App
