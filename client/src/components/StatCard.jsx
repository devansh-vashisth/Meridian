/**
 * StatCard — horological KPI card with tabular-nums metric and subtle hairline chrome.
 * Props: icon, label, value, sub, color ('blue'|'green'|'amber'|'orange'|'rose'|'purple'|'slate'), progress, progressLabel
 */
const colorMap = {
  blue: {
    bg: 'bg-primary-50/80',
    icon: 'text-primary-600',
    border: 'border-primary-100',
    bar: 'bg-primary-600',
  },
  green: {
    bg: 'bg-emerald-50/80',
    icon: 'text-emerald-600',
    border: 'border-emerald-100',
    bar: 'bg-emerald-600',
  },
  amber: {
    bg: 'bg-amber-50/80',
    icon: 'text-amber-600',
    border: 'border-amber-200/70',
    bar: 'bg-amber-500',
  },
  orange: {
    bg: 'bg-amber-50/80',
    icon: 'text-amber-600',
    border: 'border-amber-200/70',
    bar: 'bg-amber-500',
  },
  rose: {
    bg: 'bg-rose-50/80',
    icon: 'text-rose-600',
    border: 'border-rose-100',
    bar: 'bg-rose-600',
  },
  purple: {
    bg: 'bg-indigo-50/80',
    icon: 'text-indigo-600',
    border: 'border-indigo-100',
    bar: 'bg-indigo-600',
  },
  slate: {
    bg: 'bg-slate-100/80',
    icon: 'text-slate-600',
    border: 'border-slate-200/80',
    bar: 'bg-slate-700',
  },
}

export default function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color = 'blue',
  progress,
  progressLabel,
  className = '',
}) {
  const c = colorMap[color] ?? colorMap.blue
  const clampedProgress =
    progress !== undefined ? Math.max(0, Math.min(100, Number(progress) || 0)) : undefined

  return (
    <div
      className={`bg-white rounded-2xl p-5 border border-slate-200/80 shadow-card transition-colors duration-150 hover:border-slate-300/90 ${className}`}
    >
      <div className="flex items-start justify-between gap-2 mb-3.5">
        <div
          className={`w-9 h-9 rounded-xl ${c.bg} border ${c.border} flex items-center justify-center flex-shrink-0`}
        >
          {Icon && <Icon className={`w-4.5 h-4.5 w-[18px] h-[18px] ${c.icon}`} strokeWidth={1.75} aria-hidden="true" />}
        </div>
        {sub && (
          <span className="text-xs text-slate-500 font-medium text-right leading-tight">
            {sub}
          </span>
        )}
      </div>

      <p className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-slate-900 leading-none mb-1.5">
        {value}
      </p>
      <p className="text-xs font-medium text-slate-500">{label}</p>

      {clampedProgress !== undefined && (
        <div className="mt-3.5 pt-3 border-t border-slate-100">
          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${c.bar}`}
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-1.5">
            {progressLabel || `${Math.round(clampedProgress)}% of daily goal`}
          </p>
        </div>
      )}
    </div>
  )
}
