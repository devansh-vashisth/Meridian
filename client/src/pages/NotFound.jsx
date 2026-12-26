import { Link } from 'react-router-dom'
import { ArrowLeft, LayoutDashboard, Timer } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-white border border-slate-200/90 rounded-2xl p-8 shadow-card text-center">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary-600 mb-2">
          Error 404
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-2">
          Page not found
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed mb-7">
          This route does not exist or has moved. Return to your study workspace or open the
          focus timer directly.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <Link to="/dashboard" className="btn-primary w-full sm:w-auto">
            <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            Dashboard
          </Link>
          <Link to="/focus" className="btn-secondary w-full sm:w-auto">
            <Timer className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            Focus Timer
          </Link>
        </div>

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 mt-6 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          Back to Home
        </Link>
      </div>
    </div>
  )
}
