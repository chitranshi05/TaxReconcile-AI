import React, { useEffect, useState } from 'react'
import { getCurrentUser, loginUser, registerUser, type AuthUser } from '../services/auth'
import { EyeIcon, EyeOffIcon, MoonIcon, SunIcon } from '../components/Icons'
import { SUPPORTED_UPLOAD_LABELS } from '../constants/fileFormats'

export type AuthMode = 'LOGIN' | 'SIGNUP'

interface AuthPageProps {
  initialMode?: AuthMode
  onModeChange?: (mode: AuthMode) => void
  onAuthenticated: (user: AuthUser) => void
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  sessionMessage?: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function AuthPage({
  initialMode = 'LOGIN',
  onModeChange,
  onAuthenticated,
  theme,
  onToggleTheme,
  sessionMessage = '',
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setMode(initialMode)
    setError('')
  }, [initialMode])

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setError('')
    setShowPassword(false)
    setShowConfirmPassword(false)
    onModeChange?.(nextMode)
  }

  function validateForm(): string | null {
    const trimmedEmail = email.trim()

    if (mode === 'SIGNUP') {
      const trimmedName = name.trim()
      if (trimmedName.length < 2) {
        return 'Full name must be at least 2 characters.'
      }
      if (trimmedName.length > 100) {
        return 'Full name must not exceed 100 characters.'
      }
    }

    if (!trimmedEmail) {
      return 'Please enter your email address.'
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      return 'Please enter a valid email address.'
    }

    if (!password) {
      return 'Please enter your password.'
    }

    if (mode === 'SIGNUP') {
      if (password.length < 8) {
        return 'Password must be at least 8 characters long.'
      }
      if (password.length > 128) {
        return 'Password must not exceed 128 characters.'
      }
      if (password !== confirmPassword) {
        return 'Passwords do not match.'
      }
    }

    return null
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    const validationError = validateForm()
    if (validationError) {
      setError(validationError)
      return
    }

    setLoading(true)
    const normalizedEmail = email.trim().toLowerCase()

    try {
      if (mode === 'SIGNUP') {
        const registeredUser = await registerUser(name.trim(), normalizedEmail, password)
        try {
          const verifiedUser = await getCurrentUser()
          onAuthenticated(verifiedUser)
        } catch {
          onAuthenticated(registeredUser)
        }
      } else {
        await loginUser(normalizedEmail, password)
        const user = await getCurrentUser()
        onAuthenticated(user)
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : mode === 'SIGNUP'
            ? 'Unable to complete sign up. Please verify your details and try again.'
            : 'Invalid email or password.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      {/* Left Section — Institutional Branding */}
      <section className="auth-brand-panel" aria-label="TaxReconcile AI Overview">
        <div className="auth-brand-top">
          <div className="auth-monogram-row">
            <span className="auth-monogram" aria-hidden="true">TR</span>
            <span className="auth-edition-tag">Private Ledger · Institutional Edition</span>
          </div>

          <h1 className="auth-brand-heading">TaxReconcile AI</h1>
          <p className="auth-brand-tagline">
            Intelligent Financial Reconciliation &amp; Tax Compliance
          </p>
          <div className="auth-brass-rule" />
        </div>

        <div className="auth-pillars" aria-label="Platform Capabilities">
          <div className="auth-pillar-item">
            <span className="auth-pillar-index">01</span>
            <div>
              <div className="auth-pillar-title">Multi-Source Statement Ingestion</div>
              <div className="auth-pillar-desc">
                Normalize bank statements and accounting ledgers across {SUPPORTED_UPLOAD_LABELS} with deterministic schema mapping.
              </div>
            </div>
          </div>

          <div className="auth-pillar-item">
            <span className="auth-pillar-index">02</span>
            <div>
              <div className="auth-pillar-title">Cross-Ledger Reconciliation</div>
              <div className="auth-pillar-desc">
                Precision transaction matching, duplicate detection, and variance scoring with full audit explainability.
              </div>
            </div>
          </div>

          <div className="auth-pillar-item">
            <span className="auth-pillar-index">03</span>
            <div>
              <div className="auth-pillar-title">Statutory Tax Governance</div>
              <div className="auth-pillar-desc">
                Automated Indian Income Tax validation, TDS discrepancy surveillance, and archival workbook exports.
              </div>
            </div>
          </div>
        </div>

        <div className="auth-brand-footer">
          <span>Encrypted JWT Session Governance</span>
          <span>Income Tax Act · FY 2023–26</span>
        </div>
      </section>

      {/* Right Section — Authentication Panel */}
      <section className="auth-form-panel">
        <div className="auth-topbar-utility">
          <button
            type="button"
            className="topbar-btn theme-toggle-btn"
            onClick={onToggleTheme}
            title={theme === 'light' ? 'Switch to Midnight Crème Dark' : 'Switch to Warm Crème Light'}
            aria-label="Toggle theme"
          >
            {theme === 'light' ? (
              <>
                <MoonIcon size={14} />
                <span>Midnight</span>
              </>
            ) : (
              <>
                <SunIcon size={14} />
                <span>Crème</span>
              </>
            )}
          </button>
        </div>

        <div className="auth-card-wrapper">
          <div className="auth-card">
            <div className="auth-card-header">
              <div className="auth-kicker">
                {mode === 'LOGIN' ? 'Authorized Access' : 'New Operator Onboarding'}
              </div>
              <h2 className="auth-card-title">
                {mode === 'LOGIN' ? 'Sign in to your ledger' : 'Create your account'}
              </h2>
              <p className="auth-card-subtitle">
                {mode === 'LOGIN'
                  ? 'Enter your credentials to access statements, reconciliations, and tax audit reports.'
                  : 'Set up an institutional account to begin reconciling statements immediately.'}
              </p>
            </div>

            <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'LOGIN'}
                className={`auth-mode-tab${mode === 'LOGIN' ? ' active' : ''}`}
                onClick={() => switchMode('LOGIN')}
              >
                Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'SIGNUP'}
                className={`auth-mode-tab${mode === 'SIGNUP' ? ' active' : ''}`}
                onClick={() => switchMode('SIGNUP')}
              >
                Sign Up
              </button>
            </div>

            {sessionMessage && !error && (
              <div className="auth-notice" role="status">
                {sessionMessage}
              </div>
            )}

            {error && (
              <div className="auth-error-banner" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              {mode === 'SIGNUP' && (
                <div className="form-group">
                  <label className="form-label" htmlFor="auth-name">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    className="form-input"
                    autoComplete="name"
                    placeholder="e.g. Aditya Pandey"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={loading}
                    required
                  />
                </div>
              )}

              <div className="form-group">
                <label className="form-label" htmlFor="auth-email">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  className="form-input"
                  autoComplete="email"
                  placeholder="auditor@firm.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="auth-password">
                  Password
                </label>
                <div className="password-input-wrap">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    className="form-input password-input"
                    autoComplete={mode === 'LOGIN' ? 'current-password' : 'new-password'}
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    disabled={loading}
                  >
                    {showPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
                  </button>
                </div>
                {mode === 'SIGNUP' && (
                  <span className="auth-field-hint">Minimum 8 characters required.</span>
                )}
              </div>

              {mode === 'SIGNUP' && (
                <div className="form-group">
                  <label className="form-label" htmlFor="auth-confirm-password">
                    Confirm Password
                  </label>
                  <div className="password-input-wrap">
                    <input
                      id="auth-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      className="form-input password-input"
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={loading}
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle-btn"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      title={showConfirmPassword ? 'Hide password' : 'Show password'}
                      disabled={loading}
                    >
                      {showConfirmPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary auth-submit-btn"
                disabled={loading}
              >
                {loading
                  ? mode === 'LOGIN'
                    ? 'Verifying Credentials…'
                    : 'Creating Account…'
                  : mode === 'LOGIN'
                    ? 'Login'
                    : 'Sign Up'}
              </button>
            </form>

            <div className="auth-switch-footer">
              {mode === 'LOGIN' ? (
                <>
                  <span>New to TaxReconcile AI?</span>{' '}
                  <button
                    type="button"
                    className="auth-switch-link"
                    onClick={() => switchMode('SIGNUP')}
                    disabled={loading}
                  >
                    Sign Up
                  </button>
                </>
              ) : (
                <>
                  <span>Already have an account?</span>{' '}
                  <button
                    type="button"
                    className="auth-switch-link"
                    onClick={() => switchMode('LOGIN')}
                    disabled={loading}
                  >
                    Login
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
