import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react'
import { useStudy } from '../context/StudyContext'

const variantStyles = {
  success: {
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
    accent: 'border-l-emerald-500',
  },
  warning: {
    icon: AlertTriangle,
    iconColor: 'text-amber-600',
    accent: 'border-l-amber-500',
  },
  error: {
    icon: AlertCircle,
    iconColor: 'text-rose-600',
    accent: 'border-l-rose-500',
  },
  info: {
    icon: Info,
    iconColor: 'text-primary-600',
    accent: 'border-l-primary-600',
  },
}

export default function ToastHost() {
  const { toasts, dismissToast } = useStudy()

  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      aria-live="polite"
      aria-relevant="additions removals"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const style = variantStyles[toast.variant] || variantStyles.info
          const Icon = style.icon
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              role="status"
              className={`pointer-events-auto bg-white border border-slate-200/90 border-l-[3px] ${style.accent} rounded-xl shadow-popover px-3.5 py-3 flex items-start gap-3`}
            >
              <Icon
                className={`w-4 h-4 mt-0.5 flex-shrink-0 ${style.iconColor}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 leading-snug">
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="p-1 -mr-1 -mt-0.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
