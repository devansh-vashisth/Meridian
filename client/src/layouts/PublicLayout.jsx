import { useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { Menu, X, Clock, ArrowRight } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../context/AuthContext'

const navLinks = [
  { label: 'Two Modes', href: '/#modes' },
  { label: 'Features', href: '/#features' },
  { label: 'How It Works', href: '/#how-it-works' },
]

export default function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { isAuthenticated } = useAuth()

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <nav
          className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between"
          aria-label="Primary navigation"
        >
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5" aria-label="FocusClock Home">
            <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center shadow-button">
              <Clock className="w-4 h-4 text-white" strokeWidth={2} aria-hidden="true" />
            </div>
            <span className="font-display text-slate-900 font-bold text-lg tracking-tight">
              Focus<span className="text-primary-600">Clock</span>
            </span>
          </Link>

          {/* Desktop links */}
          <ul className="hidden md:flex items-center gap-7">
            {navLinks.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="nav-link">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>

          {/* Desktop CTAs */}
          <div className="hidden md:flex items-center gap-2.5">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn-primary py-2 px-4">
                Open Workspace
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">
                  Sign In
                </Link>
                <Link to="/focus" className="btn-primary py-2 px-4">
                  Start Studying
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </>
            )}
          </div>

          {/* Mobile toggle */}
          <button
            id="mobile-menu-toggle"
            type="button"
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </nav>

        {/* Mobile menu */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="md:hidden overflow-hidden bg-white border-t border-slate-200/80"
            >
              <div className="px-4 py-4 flex flex-col gap-2">
                {navLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    className="text-slate-700 font-medium text-sm py-2 px-2 rounded-lg hover:bg-slate-50"
                    onClick={() => setMobileOpen(false)}
                  >
                    {link.label}
                  </a>
                ))}
                <div className="border-t border-slate-100 my-1.5" />
                {isAuthenticated ? (
                  <Link
                    to="/dashboard"
                    className="btn-primary justify-center"
                    onClick={() => setMobileOpen(false)}
                  >
                    Open Workspace
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      className="btn-secondary justify-center"
                      onClick={() => setMobileOpen(false)}
                    >
                      Sign In
                    </Link>
                    <Link
                      to="/focus"
                      className="btn-primary justify-center"
                      onClick={() => setMobileOpen(false)}
                    >
                      Start Studying Now
                    </Link>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Main content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200/80 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-8 border-b border-slate-100">
            <div className="md:col-span-1">
              <Link to="/" className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 bg-primary-600 rounded-lg flex items-center justify-center">
                  <Clock className="w-3.5 h-3.5 text-white" strokeWidth={2} aria-hidden="true" />
                </div>
                <span className="font-display text-slate-900 font-bold text-base tracking-tight">
                  Focus<span className="text-primary-600">Clock</span>
                </span>
              </Link>
              <p className="text-xs text-slate-500 leading-relaxed max-w-xs">
                A calm, precision study workspace. Local-first for solo focus, cloud-synced for
                private study groups.
              </p>
            </div>

            {[
              {
                title: 'Personal Mode',
                links: [
                  { label: 'Focus Timer', to: '/focus' },
                  { label: 'Digital Clock', to: '/clock' },
                  { label: 'Dashboard', to: '/dashboard' },
                  { label: 'Analytics & Planner', to: '/analytics' },
                ],
              },
              {
                title: 'Group Mode',
                links: [
                  { label: 'Private Study Rooms', to: '/rooms' },
                  { label: 'Friends & Dashboards', to: '/friends' },
                  { label: 'Create Account', to: '/register' },
                  { label: 'Sign In', to: '/login' },
                ],
              },
              {
                title: 'Preferences',
                links: [
                  { label: 'Timer & Sound Settings', to: '/settings' },
                  { label: 'Task Planner', to: '/planner' },
                ],
              },
            ].map((section) => (
              <div key={section.title}>
                <h3 className="font-display text-slate-900 font-semibold text-xs uppercase tracking-wider mb-3">
                  {section.title}
                </h3>
                <ul className="space-y-2">
                  {section.links.map((l) => (
                    <li key={l.label}>
                      <Link
                        to={l.to}
                        className="text-sm text-slate-600 hover:text-slate-900 transition-colors"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <p className="font-mono">© {new Date().getFullYear()} FocusClock</p>
            <p>Local-first personal study &amp; real-time private study rooms.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
