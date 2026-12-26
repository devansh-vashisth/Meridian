import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Clock,
  User,
  AtSign,
  Mail,
  Lock,
  BookOpen,
  Building2,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Timer,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/

function suggestUsername(fullName) {
  const cleaned = String(fullName || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24)
  return cleaned
}

export default function Register() {
  const navigate = useNavigate()
  const { register, isAuthenticated, authError, clearError } = useAuth()

  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [usernameTouched, setUsernameTouched] = useState(false)
  const [email, setEmail] = useState('')
  const [fieldOfStudy, setFieldOfStudy] = useState('Computer Science')
  const [institution, setInstitution] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true })
    }
  }, [isAuthenticated, navigate])

  useEffect(() => {
    return () => clearError()
  }, [clearError])

  const handleNameChange = (value) => {
    setName(value)
    if (!usernameTouched) {
      setUsername(suggestUsername(value))
    }
    if (errors.name) setErrors((prev) => ({ ...prev, name: '' }))
  }

  const handleUsernameChange = (value) => {
    setUsernameTouched(true)
    const normalized = value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)
    setUsername(normalized)
    if (errors.username) setErrors((prev) => ({ ...prev, username: '' }))
  }

  const validate = () => {
    const next = {}
    if (!name.trim() || name.trim().length < 2) {
      next.name = 'Enter your full name (at least 2 characters).'
    }
    if (!USERNAME_REGEX.test(username.trim())) {
      next.username = 'Username must be 3–24 characters using lowercase letters, numbers, or underscores.'
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Enter a valid email address.'
    }
    if (!password || password.length < 8) {
      next.password = 'Password must be at least 8 characters.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    clearError()
    if (!validate()) return

    setSubmitting(true)
    try {
      await register({
        name: name.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password,
        fieldOfStudy,
        institution: institution.trim(),
      })
      navigate('/dashboard', { replace: true })
    } catch {
      // Error surfaced via authError
    } finally {
      setSubmitting(false)
    }
  }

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
            Create Group Account
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            Sync Personal Mode data to the cloud and join private study rooms.
          </p>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 shadow-card">
          {authError && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200/80 flex items-start gap-2.5 text-rose-800"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="text-xs font-medium leading-relaxed">{authError}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="reg-name" className="form-label">
                Full name
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="reg-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Amina Patel"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  aria-invalid={Boolean(errors.name)}
                  className={`form-input pl-10 ${errors.name ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
                />
              </div>
              {errors.name && <p className="text-xs text-rose-600 mt-1">{errors.name}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="reg-username" className="form-label mb-0">
                  Username
                </label>
                <span className="text-[11px] font-mono text-slate-400">3–24 chars</span>
              </div>
              <div className="relative">
                <AtSign
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="reg-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  placeholder="amina_patel"
                  value={username}
                  onChange={(e) => handleUsernameChange(e.target.value)}
                  aria-invalid={Boolean(errors.username)}
                  className={`form-input pl-10 font-mono text-sm ${errors.username ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
                />
              </div>
              {errors.username ? (
                <p className="text-xs text-rose-600 mt-1">{errors.username}</p>
              ) : (
                <p className="text-[11px] text-slate-500 mt-1">
                  Lowercase letters, numbers, and underscores. Friends can add you by username or
                  your generated friend code.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-email" className="form-label">
                Email address
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@university.edu"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (errors.email) setErrors((prev) => ({ ...prev, email: '' }))
                  }}
                  aria-invalid={Boolean(errors.email)}
                  className={`form-input pl-10 ${errors.email ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
                />
              </div>
              {errors.email && <p className="text-xs text-rose-600 mt-1">{errors.email}</p>}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-field" className="form-label">
                  Field of study
                </label>
                <div className="relative">
                  <BookOpen
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <select
                    id="reg-field"
                    value={fieldOfStudy}
                    onChange={(e) => setFieldOfStudy(e.target.value)}
                    className="form-input pl-10"
                  >
                    <option value="Computer Science">Computer Science</option>
                    <option value="Mathematics">Mathematics</option>
                    <option value="Engineering">Engineering</option>
                    <option value="Medicine & Biology">Medicine &amp; Biology</option>
                    <option value="Law & Humanities">Law &amp; Humanities</option>
                    <option value="Business & Finance">Business &amp; Finance</option>
                    <option value="General">General Studies</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="reg-institution" className="form-label">
                  Institution <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <div className="relative">
                  <Building2
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    id="reg-institution"
                    type="text"
                    placeholder="University or school"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className="form-input pl-10"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="reg-password" className="form-label">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    if (errors.password) setErrors((prev) => ({ ...prev, password: '' }))
                  }}
                  aria-invalid={Boolean(errors.password)}
                  className={`form-input pl-10 pr-10 ${errors.password ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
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
              {errors.password && <p className="text-xs text-rose-600 mt-1">{errors.password}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5 mt-1"
            >
              {submitting ? 'Creating account...' : 'Create Group Account'}
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </form>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200/80" />
            </div>
            <div className="relative flex justify-center text-[11px]">
              <span className="bg-white px-3 text-slate-400 font-medium">Just studying solo?</span>
            </div>
          </div>

          <Link to="/focus" className="btn-secondary w-full py-2.5 text-xs sm:text-sm">
            <Timer className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
            Continue in Personal Mode
          </Link>

          <p className="text-center text-xs text-slate-600 mt-6">
            Already have an account?{' '}
            <Link to="/login" className="text-primary-600 font-semibold hover:text-primary-700">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
