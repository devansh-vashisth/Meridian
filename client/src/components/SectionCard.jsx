/**
 * SectionCard — crisp hairline surface container for workspace sections.
 */
export default function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = '',
  bodyClassName = '',
  noPadding = false,
}) {
  return (
    <section
      className={`bg-white border border-slate-200/80 rounded-2xl shadow-card ${
        noPadding ? '' : 'p-5 sm:p-6'
      } ${className}`}
    >
      {(title || action) && (
        <div
          className={`flex items-start justify-between gap-3 ${
            noPadding ? 'px-5 sm:px-6 pt-5 pb-4 border-b border-slate-100' : 'mb-4'
          }`}
        >
          <div className="min-w-0">
            {title && (
              <h2 className="font-display font-semibold text-slate-900 text-base leading-snug">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          {action && <div className="flex-shrink-0">{action}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}
