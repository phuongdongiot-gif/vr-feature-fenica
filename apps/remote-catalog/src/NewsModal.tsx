import { ExternalLink, RefreshCw } from 'lucide-react'
import { EmptyState, ErrorState, SkeletonCard, SpringModal, formatDateVi } from '@vr/ui-kit'
import { useWpNewsQuery } from './api/queries'

export default function NewsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data: posts = [], isPending, isError, isFetching, refetch } = useWpNewsQuery(open, 9)

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Tin tức & Sự kiện"
      subtitle="Cập nhật tin tức và sự kiện mới nhất từ fenica.vn"
      maxWidth="max-w-6xl 2xl:max-w-[86vw]"
    >
      {isPending && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 6 }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {isError && !isPending && (
        <ErrorState
          title="Không thể kết nối tới máy chủ tin tức"
          description="Hệ thống chưa thể tải bài viết mới nhất từ fenica.vn lúc này."
          onRetry={() => refetch()}
          action={
            <a
              href="https://fenica.vn"
              target="_blank"
              rel="noreferrer"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:border-gold-400/50 hover:text-gold-300 active:scale-95"
            >
              <span>Xem trên fenica.vn</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          }
        />
      )}

      {!isPending && !isError && posts.length === 0 && (
        <EmptyState label="Chưa có bài viết tin tức nào." />
      )}

      {!isPending && !isError && posts.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Hiển thị {posts.length} bài viết mới nhất</span>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-gold-400/50 hover:text-gold-300 active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{isFetching ? 'Đang cập nhật...' : 'Làm mới'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
            {posts.map((p) => (
              <a
                key={p.id}
                href={p.link}
                target="_blank"
                rel="noreferrer"
                className="interactive-card group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#060d16]/70"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-navy-950">
                  {p.thumb && (
                    <img
                      src={p.thumb}
                      alt={p.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="text-[10px] font-semibold text-gold-400">
                    {formatDateVi(p.date)}
                  </div>
                  <h3 className="mt-1 line-clamp-2 text-sm font-bold text-white group-hover:text-gold-300">
                    {p.title}
                  </h3>
                  <p className="mt-2 line-clamp-3 text-xs text-slate-300">{p.excerpt}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-gold-300/90 transition-transform duration-200 group-hover:translate-x-1">
                    <span>Xem chi tiết</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </SpringModal>
  )
}
