import { Link } from 'react-router-dom'
import {
  Lock,
  Users,
  CloudUpload,
  ShieldCheck,
  ArrowRight,
  Timer,
} from 'lucide-react'

const DEFAULT_HIGHLIGHTS = [
  {
    icon: Users,
    title: 'Private Study Rooms',
    description:
      'Study alongside friends with invite codes, live subject status, and optional synced Pomodoro intervals.',
  },
  {
    icon: ShieldCheck,
    title: 'Granular Dashboard Privacy',
    description:
      'Choose Public, Friends Only, or Private visibility and control every metric others can see.',
  },
  {
    icon: CloudUpload,
    title: 'Automatic Local Sync',
    description:
      'Your existing Personal Mode sessions, subjects, and tasks transfer automatically when you sign in.',
  },
]

export default function GroupModeGate({
  feature = 'Group Mode',
  title = 'Sign in to unlock Group Study',
  description = 'You are currently studying in local-first Personal Mode. Create a free account or sign in to sync your study history and join friends in real time.',
  highlights = DEFAULT_HIGHLIGHTS,
  icon: HeaderIcon = Lock,
}) {
  return (
    <div className="max-w-3xl mx-auto py-8 sm:py-12">
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card overflow-hidden">
        {/* Top section */}
        <div className="p-6 sm:p-8 border-b border-slate-100">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-10 h-10 rounded-xl bg-primary-50 border border-primary-100 flex items-center justify-center">
              <HeaderIcon
                className="w-5 h-5 text-primary-600"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>
            <span className="badge-blue font-mono text-[11px] uppercase tracking-wider">
              {feature}
            </span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-2">
            {title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
            {description}
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-6">
            <Link to="/register" className="btn-primary px-5 py-2.5">
              Create Group Account
              <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
            <Link to="/login" className="btn-secondary px-5 py-2.5">
              Sign In
            </Link>
            <Link to="/focus" className="btn-ghost text-slate-500">
              <Timer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              Continue in Personal Mode
            </Link>
          </div>
        </div>

        {/* Highlights grid */}
        <div className="grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-slate-50/60">
          {highlights.map((item) => {
            const Icon = item.icon || ShieldCheck
            return (
              <div key={item.title} className="p-5 sm:p-6">
                <Icon
                  className="w-4 h-4 text-primary-600 mb-2.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <h2 className="font-display text-sm font-semibold text-slate-900 mb-1">
                  {item.title}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {item.description}
                </p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
