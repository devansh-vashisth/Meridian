import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import {
  Clock,
  Lock,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Timer,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login, isAuthenticated, authError, clearError } = useAuth()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [fieldError, setFieldError] = useState('')

  const destination = location.state?.from || '/dashboard'

  useEffect(() => {
    if (isAuthenticated) {
      navigate(destination, { replace: true })
    }
  }, [isAuthenticated, navigate, destination])

  useEffect(() => {
    return () => clearError()
  }, [clearError])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFieldError('')
    clearError()

    const trimmedId = identifier.trim()
    if (!trimmedId) {
      setFieldError('Enter your email address or username.')
      return
    }
    if (!password) {
      setFieldError('Enter your password.')
      return
    }

    setSubmitting(true)
    try {
      await login({ identifier: trimmedId, email: trimmedId, password })
      navigate(destination, { replace: true })
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false)
    }
  }

  const displayError = fieldError || authError

  return (
    <div className="py-12 sm:py-16 px-4 flex items-center justify-center bg-[#F8FAFC] min-h-[calc(100vh-4rem)]">
      <div className="w-full max-w-md">
        <div className="text-center mb-7">
          <Link to="/" className="inline-flex items-center justify-center mb-4">
            <div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center shadow-button">
              <Clock className="w-5 h-5 text-white" strokeWidth={2} aria-hidden="true" />
            </div>
          </Link>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Sign in to FocusClock
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Access cloud sync, private study rooms, and friend dashboards.
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 shadow-card">
          {displayError && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200/80 flex items-start gap-2.5 text-rose-800"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="text-xs font-medium leading-relaxed">{displayError}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="login-identifier" className="form-label">
                Email or username
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  required
                  placeholder="you@university.edu or username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value)
                    if (fieldError) setFieldError('')
                  }}
                  className="form-input pl-10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="form-label">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (fieldError) setFieldError('')
                  }}
                  className="form-input pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 transition-colors"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5 mt-1"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </form>

          <p className="text-[11px] text-slate-500 text-center mt-4 leading-relaxed">
            Any local Personal Mode sessions on this browser sync automatically when you sign in.
          </p>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200/80" />
            </div>
            <div className="relative flex justify-center text-[11px]">
              <span className="bg-white px-3 text-slate-400 font-medium">Or study solo</span>
            </div>
          </div>

          <Link
            to="/focus"
            className="btn-secondary w-full py-2.5 text-xs sm:text-sm"
          >
            <Timer className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
            Continue in Personal Mode (No Account Needed)
          </Link>

          <p className="text-center text-xs text-slate-600 mt-6">
            New to Group Mode?{' '}
            <Link to="/register" className="text-primary-600 font-semibold hover:text-primary-700">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
