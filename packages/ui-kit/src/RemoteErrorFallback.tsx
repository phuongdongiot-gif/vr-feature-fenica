import { AlertTriangle, RotateCcw } from 'lucide-react'

interface RemoteErrorFallbackProps {
  name?: string
  onRetry?: () => void
}

export function RemoteErrorFallback({ name = 'phân hệ', onRetry }: RemoteErrorFallbackProps) {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#09121d]/92 p-6 text-center backdrop-blur-md">
      <div className="glass-surface-gold flex max-w-md flex-col items-center gap-3 rounded-3xl p-6">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-300">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold text-gold-300">Tạm thời không kết nối được {name}</h3>
        <p className="text-xs leading-relaxed text-slate-300">
          Phân hệ micro-frontend này đang được cập nhật hoặc ngoại tuyến. Các chế độ khác của hệ sinh thái vẫn hoạt động bình thường.
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="btn-shimmer mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-gold-500 to-gold-600 px-4 py-2 text-xs font-bold text-navy-950 shadow-lg shadow-gold-500/20 transition hover:brightness-110 active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Thử tải lại
          </button>
        )}
      </div>
    </div>
  )
}
