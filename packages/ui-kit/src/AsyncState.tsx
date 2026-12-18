import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { AlertCircle, Inbox, Loader2, RefreshCw } from 'lucide-react'
import { cn } from './utils'

export function LoadingState({
  label = 'Đang tải dữ liệu...',
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('flex h-64 flex-col items-center justify-center gap-3 text-gold-300', className)}
    >
      <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
      <span className="text-xs font-medium tracking-wide text-slate-300">{label}</span>
    </div>
  )
}

export function ErrorState({
  title = 'Không thể tải dữ liệu',
  description = 'Vui lòng kiểm tra kết nối mạng và thử lại sau giây lát.',
  onRetry,
  action,
  className,
}: {
  title?: string
  description?: string
  onRetry?: () => void
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex h-60 flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#060d16]/70 px-6 text-center',
        className
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-gold-400/30 bg-gold-500/10 text-gold-300">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <div>
        <h3 className="text-sm font-bold text-white">{title}</h3>
        <p className="mt-1 max-w-md text-xs text-slate-300">{description}</p>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gold-500 px-4 py-2 text-xs font-bold text-navy-950 transition hover:bg-gold-400 active:scale-95"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thử lại</span>
          </button>
        )}
        {action}
      </div>
    </div>
  )
}

export function EmptyState({
  label = 'Chưa có nội dung hiển thị.',
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex h-52 flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#060d16]/60 text-slate-300',
        className
      )}
    >
      <Inbox className="h-6 w-6 text-slate-400" aria-hidden="true" />
      <p className="text-xs font-medium">{label}</p>
    </div>
  )
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex animate-pulse flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#060d16]/70',
        className
      )}
    >
      <div className="aspect-[16/10] w-full bg-white/8" />
      <div className="space-y-2.5 p-4">
        <div className="h-2.5 w-20 rounded-full bg-gold-400/20" />
        <div className="h-3.5 w-full rounded bg-white/10" />
        <div className="h-3.5 w-3/4 rounded bg-white/10" />
        <div className="h-2.5 w-full rounded bg-white/6" />
        <div className="h-2.5 w-5/6 rounded bg-white/6" />
      </div>
    </div>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
  size?: 'sm' | 'md'
}

export function IconButton({
  active = false,
  size = 'md',
  className,
  children,
  ...rest
}: IconButtonProps) {
  const hasDisplayOverride = Boolean(
    className && /(?:^|\s)(?:hidden|block|inline-block|flex|inline-flex|grid)\b/.test(className)
  )
  return (
    <button
      type="button"
      className={cn(
        !hasDisplayOverride && 'inline-flex',
        'shrink-0 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40',
        size === 'sm' ? 'h-8 w-8' : 'h-9 w-9 sm:h-10 sm:w-10',
        active
          ? 'bg-gold-500 text-navy-950 shadow-lg shadow-gold-500/25'
          : 'border border-white/15 bg-white/8 text-slate-100 hover:border-gold-400/50 hover:bg-white/15 hover:text-gold-300',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
}
