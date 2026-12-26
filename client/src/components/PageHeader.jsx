/**
 * PageHeader — consistent Swiss workspace page title, optional eyebrow/subtitle, and actions.
 */
export default function PageHeader({
  title,
  subtitle,
  eyebrow,
  badge,
  children,
  className = '',
}) {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6 pb-4 border-b border-slate-200/70 ${className}`}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-mono font-semibold uppercase tracking-widest text-slate-500 mb-1">
            {eyebrow}
          </p>
        )}
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 leading-tight">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="text-slate-600 text-sm mt-1 leading-relaxed">{subtitle}</p>
        )}
      </div>
      {children && (
        <div className="flex items-center gap-2 flex-wrap flex-shrink-0">{children}</div>
      )}
    </div>
  )
}
