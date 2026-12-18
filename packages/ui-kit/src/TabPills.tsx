import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { animated, useSpring } from '@react-spring/web'
import { cn } from './utils'

export interface TabOption<T extends string = string> {
  id: T
  label: string
  count?: number
}

interface TabPillsProps<T extends string = string> {
  options: TabOption<T>[]
  value: T
  onChange: (id: T) => void
  className?: string
  ariaLabel?: string
}

export function TabPills<T extends string = string>({
  options,
  value,
  onChange,
  className = '',
  ariaLabel = 'Chuyển tab nội dung',
}: TabPillsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null)
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [ready, setReady] = useState(false)
  const [indicator, api] = useSpring(() => ({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    config: { tension: 380, friction: 32 },
  }))

  const activeIdx = options.findIndex((o) => o.id === value)

  const measure = useCallback(
    (immediate = false) => {
      const btn = btnRefs.current[activeIdx]
      if (!btn) return
      api.start({
        x: btn.offsetLeft,
        y: btn.offsetTop,
        width: btn.offsetWidth,
        height: btn.offsetHeight,
        immediate,
      })
      if (!ready) setReady(true)
    },
    [activeIdx, api, ready]
  )

  useLayoutEffect(() => {
    measure(!ready)
    if (ready) {
      btnRefs.current[activeIdx]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIdx, options.length])

  useEffect(() => {
    const el = listRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure(true))
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure])

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (options.length <= 1) return
    let next = -1
    if (e.key === 'ArrowRight') next = (idx + 1) % options.length
    else if (e.key === 'ArrowLeft') next = (idx - 1 + options.length) % options.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = options.length - 1
    if (next !== -1) {
      e.preventDefault()
      onChange(options[next].id)
      btnRefs.current[next]?.focus()
    }
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'custom-scrollbar relative flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-white/12 bg-[#060d16]/75 p-1 sm:flex-wrap sm:overflow-visible',
        className
      )}
    >
      {/* Gliding spring gold pill indicator */}
      {ready && activeIdx >= 0 && (
        <animated.span
          aria-hidden="true"
          style={{
            width: indicator.width,
            height: indicator.height,
            transform: indicator.x.to((x) => `translate3d(${x}px, ${indicator.y.get()}px, 0)`),
          }}
          className="pointer-events-none absolute top-0 left-0 rounded-full bg-gradient-to-r from-gold-400 via-gold-500 to-gold-600 shadow-[0_6px_20px_rgba(212,174,111,0.38)] will-change-transform"
        />
      )}

      {options.map((opt, idx) => {
        const active = opt.id === value
        return (
          <button
            key={opt.id}
            ref={(el) => {
              btnRefs.current[idx] = el
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.id)}
            onKeyDown={(e) => onKeyDown(e, idx)}
            className={cn(
              'relative z-10 inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-bold tracking-wide transition-all duration-200 active:scale-95 sm:px-3.5 sm:text-xs',
              active ? 'text-navy-950' : 'text-slate-200 hover:bg-white/8 hover:text-white'
            )}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-extrabold transition-colors',
                  active ? 'bg-navy-950/20 text-navy-950' : 'bg-white/10 text-gold-300'
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
