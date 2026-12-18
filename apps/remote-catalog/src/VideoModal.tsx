import { useMemo, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight, ExternalLink, Play } from 'lucide-react'
import {
  EmptyState,
  SpringModal,
  TabPills,
  formatDateVi,
  getYoutubeEmbedUrl,
  getYoutubeThumb,
  getYoutubeWatchUrl,
  padZero,
  useKeydown,
} from '@vr/ui-kit'
import { YOUTUBE_VIDEOS, type YoutubeVideoItem } from '@vr/data-fenica'

type CategoryFilter = 'all' | YoutubeVideoItem['category']

const CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'Tiến độ', label: 'Tiến độ' },
  { id: 'Căn hộ mẫu', label: 'Căn hộ mẫu' },
  { id: 'Sự kiện', label: 'Sự kiện' },
  { id: 'Giới thiệu', label: 'Giới thiệu' },
]

export default function VideoModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)

  const videos = useMemo(
    () => (category === 'all' ? YOUTUBE_VIDEOS : YOUTUBE_VIDEOS.filter((v) => v.category === category)),
    [category]
  )

  const safeIndex = Math.min(index, Math.max(0, videos.length - 1))
  const current = videos[safeIndex]

  const go = (dir: number) => {
    if (videos.length <= 1) return
    setPlaying(false)
    setIndex((safeIndex + dir + videos.length) % videos.length)
  }

  useKeydown(
    (e) => {
      if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'ArrowRight') go(1)
    },
    open && videos.length > 1
  )

  return (
    <SpringModal
      open={open}
      onClose={() => {
        setPlaying(false)
        onClose()
      }}
      title="Thư viện Video YouTube"
      subtitle={`${YOUTUBE_VIDEOS.length} video chính thức đồng bộ từ fenica.vn/thu-vien/`}
      maxWidth="max-w-6xl 2xl:max-w-[86vw]"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabPills
            ariaLabel="Lọc video theo danh mục"
            value={category}
            onChange={(next) => {
              setCategory(next)
              setIndex(0)
              setPlaying(false)
            }}
            options={CATEGORIES.map((c) => ({
              id: c.id,
              label: c.label,
              count:
                c.id === 'all'
                  ? YOUTUBE_VIDEOS.length
                  : YOUTUBE_VIDEOS.filter((v) => v.category === c.id).length,
            }))}
          />

          {current && (
            <a
              href={getYoutubeWatchUrl(current.id)}
              target="_blank"
              rel="noreferrer"
              className="interactive-pill inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-gold-400/50 hover:text-gold-300 active:scale-95"
            >
              <span>Mở trên YouTube</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        {!current ? (
          <EmptyState label="Không có video nào trong danh mục này." />
        ) : (
          <>
            <div className="relative mx-auto aspect-video w-full max-w-[min(100%,calc(48dvh*1.7778))] overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl 2xl:max-w-[66vw]">
              {playing ? (
                <iframe
                  key={current.id}
                  src={getYoutubeEmbedUrl(current.id, true)}
                  title={current.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setPlaying(true)}
                  aria-label={`Phát video: ${current.title}`}
                  className="group relative h-full w-full cursor-pointer"
                >
                  <img
                    src={current.poster || getYoutubeThumb(current.id, 'hqdefault')}
                    alt={current.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-black/30 to-black/20 transition group-hover:via-black/15" />

                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-gold-300 to-gold-600 text-navy-950 shadow-[0_0_40px_rgba(212,174,111,0.55)] transition group-hover:scale-110 sm:h-20 sm:w-20">
                      <Play className="ml-1 h-7 w-7 fill-current sm:h-8 sm:w-8" aria-hidden="true" />
                    </div>
                  </div>

                  <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1.5 p-4 text-left sm:p-6">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold tracking-wider uppercase">
                      <span className="rounded-full bg-gold-500 px-2.5 py-0.5 text-navy-950">
                        {current.category}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-navy-950/70 px-2.5 py-0.5 text-slate-200 backdrop-blur-md">
                        <Calendar className="h-3 w-3 text-gold-300" aria-hidden="true" />
                        {formatDateVi(current.date)}
                      </span>
                      <span className="rounded-full border border-white/15 bg-navy-950/70 px-2.5 py-0.5 text-gold-300 backdrop-blur-md">
                        {padZero(safeIndex + 1)} / {padZero(videos.length)}
                      </span>
                    </div>
                    <h3 className="max-w-3xl text-sm font-bold text-white drop-shadow sm:text-lg">
                      {current.title}
                    </h3>
                  </div>
                </button>
              )}

              {videos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    aria-label="Video trước"
                    className="absolute top-1/2 left-3 z-10 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-navy-950/75 text-white backdrop-blur-md transition hover:border-gold-400 hover:bg-gold-500 hover:text-navy-950 active:scale-95"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => go(1)}
                    aria-label="Video tiếp theo"
                    className="absolute top-1/2 right-3 z-10 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-navy-950/75 text-white backdrop-blur-md transition hover:border-gold-400 hover:bg-gold-500 hover:text-navy-950 active:scale-95"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            <div className="custom-scrollbar flex gap-2.5 overflow-x-auto pb-1">
              {videos.map((v, i) => {
                const active = i === safeIndex
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => {
                      setPlaying(false)
                      setIndex(i)
                    }}
                    className={`interactive-card group relative w-36 shrink-0 snap-start cursor-pointer overflow-hidden rounded-xl border-2 text-left sm:w-44 ${
                      active
                        ? 'border-gold-400 shadow-[0_0_18px_rgba(212,174,111,0.3)]'
                        : 'border-white/10 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-navy-950">
                      <img
                        src={v.poster || getYoutubeThumb(v.id, 'mqdefault')}
                        alt={v.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span className="absolute top-1.5 left-1.5 rounded bg-navy-950/85 px-1.5 py-0.5 text-[9px] font-bold text-gold-300">
                        {padZero(i + 1)}
                      </span>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors duration-200 group-hover:bg-black/30"
                      >
                        <span className="flex h-8 w-8 scale-75 items-center justify-center rounded-full bg-gold-500/95 text-navy-950 opacity-0 shadow-lg transition-all duration-200 group-hover:scale-100 group-hover:opacity-100">
                          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                        </span>
                      </span>
                    </div>
                    <div className="space-y-0.5 bg-[#060d16]/90 px-2.5 py-2">
                      <div className="text-[9px] font-semibold text-gold-400 uppercase">
                        {v.category} • {formatDateVi(v.date)}
                      </div>
                      <div className="line-clamp-2 text-[10px] leading-snug font-semibold text-slate-100">
                        {v.title}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>
    </SpringModal>
  )
}
