import { useState, useEffect, useRef } from 'react'
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Clock,
  Timer,
  BarChart2,
  CalendarCheck,
  Users,
  Video,
  Settings,
  Menu,
  X,
  LogOut,
  Bell,
  Lock,
  Copy,
  Check,
  HardDrive,
  ArrowRight,
  Sparkles,
  UserPlus,
  Play,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../context/AuthContext'
import { useStudy } from '../context/StudyContext'
import { useSocket } from '../hooks/useSocket'
import ActiveTimerPill from '../components/ActiveTimerPill'

const personalNav = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/dashboard' },
  { label: 'Focus Timer', icon: Timer, to: '/focus' },
  { label: 'Clock', icon: Clock, to: '/clock' },
  { label: 'Analytics', icon: BarChart2, to: '/analytics' },
  { label: 'Planner', icon: CalendarCheck, to: '/planner' },
]

const groupNav = [
  { label: 'Friends', icon: Users, to: '/friends' },
  { label: 'Study Rooms', icon: Video, to: '/rooms' },
]

function getInitials(name, username) {
  const source = (name || username || 'FC').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function formatRelativeTime(iso) {
  if (!iso) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (diffSec < 60) return 'Just now'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  return `${Math.floor(diffSec / 86400)}d ago`
}

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)

  const notifRef = useRef(null)
  const location = useLocation()
  const navigate = useNavigate()

  const { user, isAuthenticated, logout } = useAuth()
  const { addToast } = useStudy()
  const {
    connected,
    notifications,
    pendingFriendRequests,
    unreadCount,
    markAllRead,
    refreshFriendRequests,
  } = useSocket()

  // Close notifications popover on outside click or Escape
  useEffect(() => {
    if (!notifOpen) return undefined
    const handleClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false)
      }
    }
    const handleKey = (e) => {
      if (e.key === 'Escape') setNotifOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [notifOpen])

  const handleCopyFriendCode = async () => {
    if (!user?.friendCode) return
    try {
      await navigator.clipboard.writeText(user.friendCode)
      setCopiedCode(true)
      addToast({
        title: 'Friend code copied',
        description: `${user.friendCode} copied to clipboard.`,
        variant: 'success',
        duration: 2500,
      })
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      addToast({
        title: 'Could not copy code',
        description: `Your friend code is ${user.friendCode}.`,
        variant: 'info',
      })
    }
  }

  const handleLogout = () => {
    setSidebarOpen(false)
    logout()
    navigate('/dashboard')
  }

  const toggleNotifications = () => {
    const next = !notifOpen
    setNotifOpen(next)
    if (next && isAuthenticated) {
      refreshFriendRequests()
    }
  }

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand header */}
      <div className="h-14 px-4 border-b border-slate-200/80 flex items-center justify-between flex-shrink-0">
        <Link
          to="/"
          className="flex items-center gap-2.5 group"
          onClick={() => setSidebarOpen(false)}
        >
          <div className="w-7 h-7 bg-primary-600 rounded-lg flex items-center justify-center shadow-button">
            <Clock className="w-4 h-4 text-white" strokeWidth={2} aria-hidden="true" />
          </div>
          <span className="font-display text-slate-900 font-bold text-base tracking-tight">
            Focus<span className="text-primary-600">Clock</span>
          </span>
        </Link>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation sidebar"
        >
          <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-5" aria-label="Workspace navigation">
        {/* Personal Mode group */}
        <div>
          <p className="px-3 mb-1.5 text-[11px] font-mono font-semibold uppercase tracking-widest text-slate-400">
            Personal
          </p>
          <ul className="space-y-0.5">
            {personalNav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                  onClick={() => setSidebarOpen(false)}
                >
                  <item.icon
                    className="w-[17px] h-[17px] flex-shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        {/* Group Mode group */}
        <div>
          <div className="px-3 mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-mono font-semibold uppercase tracking-widest text-slate-400">
              Group
            </p>
            {!isAuthenticated && (
              <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Sign in
              </span>
            )}
          </div>
          <ul className="space-y-0.5">
            {groupNav.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `sidebar-link justify-between ${isActive ? 'active' : ''}`
                  }
                  onClick={() => setSidebarOpen(false)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <item.icon
                      className="w-[17px] h-[17px] flex-shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {!isAuthenticated && (
                    <Lock
                      className="w-3.5 h-3.5 text-slate-400 flex-shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        {/* Settings */}
        <div className="pt-2 border-t border-slate-100">
          <ul className="space-y-0.5">
            <li>
              <NavLink
                to="/settings"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Settings
                  className="w-[17px] h-[17px] flex-shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Settings</span>
              </NavLink>
            </li>
          </ul>
        </div>
      </nav>

      {/* Sidebar footer: Personal Mode vs Signed-in Profile */}
      <div className="p-3 border-t border-slate-200/80 bg-slate-50/50 flex-shrink-0">
        {!isAuthenticated ? (
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 shadow-hairline">
            <div className="flex items-center gap-2 mb-1">
              <HardDrive
                className="w-3.5 h-3.5 text-slate-500 flex-shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="text-xs font-semibold text-slate-900">Personal Mode (Local)</p>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed mb-2.5">
              Saved on this device. Sign in to sync &amp; join Study Rooms.
            </p>
            <Link
              to="/login"
              onClick={() => setSidebarOpen(false)}
              className="btn-primary w-full py-2 px-3 text-xs rounded-lg"
            >
              Sign In for Cloud &amp; Rooms
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="bg-white border border-slate-200/80 rounded-xl p-2.5 shadow-hairline space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="relative w-8 h-8 rounded-lg bg-primary-600 text-white font-display text-xs font-bold flex items-center justify-center flex-shrink-0">
                {getInitials(user?.name, user?.username)}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                    connected ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                  title={connected ? 'Live sync connected' : 'Connecting...'}
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">{user?.name}</p>
                <p className="text-[11px] font-mono text-slate-500 truncate">
                  @{user?.username}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors flex-shrink-0"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {user?.friendCode && (
              <button
                type="button"
                onClick={handleCopyFriendCode}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/70 transition-colors text-left"
                title="Copy your friend code"
              >
                <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                  Friend Code
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums text-slate-800">
                  {user.friendCode}
                  {copiedCode ? (
                    <Check
                      className="w-3 h-3 text-emerald-600"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy
                      className="w-3 h-3 text-slate-400"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )

  const onFocusPage = location.pathname === '/focus'

  return (
    <div className="flex h-screen bg-[#F8FAFC] overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 bg-white border-r border-slate-200/80 flex-shrink-0">
        {renderSidebarContent()}
      </aside>

      {/* Mobile sidebar drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px] z-40 lg:hidden"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="fixed left-0 top-0 h-full w-64 bg-white border-r border-slate-200/80 shadow-popover z-50 lg:hidden"
            >
              {renderSidebarContent()}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main content shell */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="bg-white border-b border-slate-200/80 h-14 flex items-center justify-between gap-3 px-4 sm:px-6 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              id="sidebar-toggle"
              type="button"
              className="lg:hidden p-2 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Open navigation sidebar"
              aria-expanded={sidebarOpen}
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </button>

            {!onFocusPage && <ActiveTimerPill />}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Notifications popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={toggleNotifications}
                className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
                aria-expanded={notifOpen}
                aria-haspopup="dialog"
              >
                <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-primary-600 text-white font-mono text-[10px] font-semibold tabular-nums flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    role="dialog"
                    aria-label="Notifications"
                    className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200/90 rounded-2xl shadow-popover z-50 overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                      <h2 className="font-display text-sm font-semibold text-slate-900">
                        Notifications
                      </h2>
                      {isAuthenticated && notifications.some((n) => !n.read) && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="text-xs font-medium text-primary-600 hover:text-primary-700"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    {!isAuthenticated ? (
                      <div className="p-4 text-center">
                        <p className="text-xs text-slate-600 leading-relaxed mb-3">
                          Sign in to receive study cheers and friend requests from your study
                          group.
                        </p>
                        <Link
                          to="/login"
                          onClick={() => setNotifOpen(false)}
                          className="btn-secondary text-xs py-1.5 px-3 w-full"
                        >
                          Sign In for Group Mode
                        </Link>
                      </div>
                    ) : pendingFriendRequests.length === 0 && notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center">
                        <Bell
                          className="w-6 h-6 text-slate-300 mx-auto mb-2"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <p className="text-xs font-medium text-slate-600">All caught up</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Friend requests and study cheers will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                        {pendingFriendRequests.map((req) => {
                          const from = req.user || req.requester || req
                          const reqId = req.friendshipId || req._id || req.id
                          return (
                            <Link
                              key={reqId}
                              to="/friends"
                              onClick={() => setNotifOpen(false)}
                              className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
                            >
                              <div className="w-7 h-7 rounded-lg bg-primary-50 border border-primary-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                                <UserPlus
                                  className="w-3.5 h-3.5 text-primary-600"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  Friend request from {from?.name || 'a student'}
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  {from?.username ? `@${from.username} · ` : ''}Review in Friends
                                </p>
                              </div>
                            </Link>
                          )
                        })}

                        {notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`flex items-start gap-3 px-4 py-3 ${
                              n.read ? 'bg-white' : 'bg-primary-50/30'
                            }`}
                          >
                            <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                              <Sparkles
                                className="w-3.5 h-3.5 text-emerald-600"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {n.title}
                                </p>
                                <span className="text-[10px] font-mono text-slate-400 flex-shrink-0">
                                  {formatRelativeTime(n.createdAt)}
                                </span>
                              </div>
                              {n.message && (
                                <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                                  {n.message}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {!onFocusPage && (
              <Link to="/focus" className="btn-primary text-xs py-2 px-3 rounded-xl">
                <Play className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Start Focus</span>
              </Link>
            )}
          </div>
        </header>

        {/* Page body */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-6xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
