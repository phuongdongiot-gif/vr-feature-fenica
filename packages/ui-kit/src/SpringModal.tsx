import { useEffect, useId, useRef, type ReactNode } from 'react'
import { animated, useTransition } from '@react-spring/web'
import { X } from 'lucide-react'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

interface SpringModalProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  maxWidth?: string
  children: ReactNode
}

export function SpringModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-6xl',
  children,
}: SpringModalProps) {
  const titleId = useId()
  const descId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return

    previousFocusRef.current = document.activeElement as HTMLElement | null

    // Defer focus slightly so the transitioned dialog node is mounted
    const raf = requestAnimationFrame(() => {
      const container = dialogRef.current
      if (!container) return
      const first = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
      ;(first ?? container).focus({ preventScroll: true })
    })

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
        return
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null)
        if (focusables.length === 0) {
          e.preventDefault()
          dialogRef.current.focus()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
      if (previousFocusRef.current && document.contains(previousFocusRef.current)) {
        previousFocusRef.current.focus({ preventScroll: true })
      }
    }
  }, [open, onClose])

  const transitions = useTransition(open, {
    from: { opacity: 0, y: 28, scale: 0.96 },
    enter: { opacity: 1, y: 0, scale: 1 },
    leave: { opacity: 0, y: 18, scale: 0.97 },
    config: { tension: 280, friction: 28, clamp: true },
  })

  return (
    <>
      {transitions(
        (style, item) =>
          item && (
            <div
              className={`fixed inset-0 z-[100] flex items-center justify-center pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] sm:p-4 md:p-6 ${
                open ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <animated.div
                aria-hidden="true"
                style={{ opacity: style.opacity }}
                onClick={onClose}
                className="absolute inset-0 bg-[#04080f]/90 backdrop-blur-xl"
              />
              <animated.div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={subtitle ? descId : undefined}
                tabIndex={-1}
                style={{
                  opacity: style.opacity,
                  transform: style.y.to((y) => `translate3d(0,${y}px,0) scale(${style.scale.get()})`),
                }}
                className={`glass-surface-gold relative z-10 flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-2xl sm:max-h-[90dvh] sm:rounded-3xl ${maxWidth}`}
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-300/75 to-transparent" />
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-gold-500/12 via-transparent to-transparent px-4 py-3 sm:px-5 sm:py-4 md:px-7">
                  <div className="min-w-0">
                    <h2 id={titleId} className="truncate text-base font-bold tracking-wide text-gold-300 sm:text-lg md:text-xl">
                      {title}
                    </h2>
                    {subtitle && (
                      <p id={descId} className="mt-0.5 line-clamp-1 text-[11px] text-slate-300 sm:text-xs">
                        {subtitle}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Đóng hộp thoại"
                    className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-gold-500 hover:text-navy-950 active:scale-95"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 md:p-6">{children}</div>
              </animated.div>
            </div>
          )
      )}
    </>
  )
}
