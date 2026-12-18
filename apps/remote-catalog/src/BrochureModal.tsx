import { useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  PanelLeft,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import {
  ErrorState,
  IconButton,
  SpringModal,
  clamp,
  cn,
  isTypingElement,
  padZero,
  useFullscreen,
  useKeydown,
} from '@vr/ui-kit'
import { BROCHURE_PDF_FILENAME, BROCHURE_PDF_URL } from '@vr/data-fenica'

// Serve worker same-origin from Host Shell public/ to avoid MF 2.0 cross-origin Worker errors
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

function PdfPageCanvas({
  doc,
  pageNumber,
  maxWidth,
  maxHeight,
  zoom,
  className,
}: {
  doc: PDFDocumentProxy
  pageNumber: number
  maxWidth: number
  maxHeight: number
  zoom: number
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [rendering, setRendering] = useState(true)

  useEffect(() => {
    let cancelled = false
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null
    setRendering(true)

    doc
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return
        const canvas = canvasRef.current
        if (!canvas) return
        const baseViewport = page.getViewport({ scale: 1 })
        const fitScale = Math.max(
          0.1,
          Math.min(maxHeight / baseViewport.height, maxWidth / baseViewport.width) * zoom
        )
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const viewport = page.getViewport({ scale: fitScale })
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        canvas.width = Math.floor(viewport.width * dpr)
        canvas.height = Math.floor(viewport.height * dpr)
        canvas.style.width = `${Math.floor(viewport.width)}px`
        canvas.style.height = `${Math.floor(viewport.height)}px`

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        renderTask = page.render({ canvasContext: ctx, viewport, canvas }) as unknown as {
          cancel: () => void
          promise: Promise<void>
        }
        return renderTask.promise
      })
      .then(() => {
        if (!cancelled) setRendering(false)
      })
      .catch((err: unknown) => {
        const name = (err as { name?: string })?.name
        if (!cancelled && name !== 'RenderingCancelledException') {
          console.warn(`[BrochureModal] Page ${pageNumber} render error:`, err)
          setRendering(false)
        }
      })

    return () => {
      cancelled = true
      renderTask?.cancel()
    }
  }, [doc, pageNumber, maxWidth, maxHeight, zoom])

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-xl border border-white/12 bg-navy-950 shadow-[0_20px_50px_rgba(0,0,0,0.65)]',
        className
      )}
    >
      <canvas ref={canvasRef} className="block" aria-label={`Trang brochure ${pageNumber}`} />
      {rendering && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-navy-950/45 backdrop-blur-[2px]">
          <Loader2 className="h-5 w-5 animate-spin text-gold-300" aria-hidden="true" />
        </div>
      )}
      <span className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-navy-950/80 px-2 py-0.5 text-[9px] font-bold text-gold-300 backdrop-blur-sm">
        {padZero(pageNumber)}
      </span>
    </div>
  )
}

function PdfThumbnail({
  doc,
  pageNumber,
  active,
  onSelect,
}: {
  doc: PDFDocumentProxy
  pageNumber: number
  active: boolean
  onSelect: () => void
}) {
  const wrapRef = useRef<HTMLButtonElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    const el = wrapRef.current
    if (!el || rendered) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return
        observer.disconnect()
        doc
          .getPage(pageNumber)
          .then((page) => {
            const canvas = canvasRef.current
            if (!canvas) return
            const vp = page.getViewport({ scale: 0.18 })
            canvas.width = Math.floor(vp.width)
            canvas.height = Math.floor(vp.height)
            const ctx = canvas.getContext('2d')
            if (!ctx) return
            return page.render({ canvasContext: ctx, viewport: vp, canvas }).promise
          })
          .then(() => setRendered(true))
          .catch(() => {})
      },
      { rootMargin: '160px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [doc, pageNumber, rendered])

  useEffect(() => {
    if (active) wrapRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [active])

  return (
    <button
      ref={wrapRef}
      type="button"
      onClick={onSelect}
      aria-label={`Đi tới trang ${pageNumber}`}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex w-full cursor-pointer flex-col items-center gap-1 rounded-xl border p-1.5 transition',
        active
          ? 'border-gold-400 bg-gold-500/15'
          : 'border-white/8 bg-white/3 opacity-75 hover:border-white/25 hover:opacity-100'
      )}
    >
      <div className="flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-lg bg-navy-950">
        <canvas ref={canvasRef} className="h-full w-full object-contain" />
      </div>
      <span className={cn('text-[10px] font-bold', active ? 'text-gold-300' : 'text-slate-300')}>
        Trang {padZero(pageNumber)}
      </span>
    </button>
  )
}

export default function BrochureModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const viewerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const { isFullscreen, toggleFullscreen } = useFullscreen(viewerRef)

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState(0)
  const [page, setPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [zoom, setZoom] = useState(1)
  const [spread, setSpread] = useState(false)
  const [showThumbs, setShowThumbs] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  )
  const [loadPct, setLoadPct] = useState(0)
  const [error, setError] = useState(false)
  const [retryKey, setRetryKey] = useState(0)
  const [stageSize, setStageSize] = useState({ width: 820, height: 520 })

  // Track stage width & height for crisp auto-fit scaling (single or 2-page spread)
  useEffect(() => {
    const el = stageRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      const pad = el.clientWidth < 520 ? 16 : 36
      setStageSize({
        width: Math.max(160, el.clientWidth - pad),
        height: Math.max(160, el.clientHeight - pad),
      })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [open, isFullscreen, showThumbs])

  // Load PDF document via pdfjs-dist
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setError(false)
    setLoadPct(0)

    const loadingTask = pdfjsLib.getDocument({
      url: BROCHURE_PDF_URL,
      cMapPacked: true,
    })
    loadingTask.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
      if (!cancelled && total > 0) {
        setLoadPct(Math.min(99, Math.round((loaded / total) * 100)))
      }
    }

    loadingTask.promise
      .then((pdf) => {
        if (cancelled) {
          void loadingTask.destroy()
          return
        }
        setDoc(pdf)
        setNumPages(pdf.numPages)
        setPage(1)
        setPageInput('1')
        setLoadPct(100)
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[BrochureModal] PDF load failed:', err)
          setError(true)
        }
      })

    return () => {
      cancelled = true
      void loadingTask.destroy()
      setDoc(null)
    }
  }, [open, retryKey])

  const stepSize = spread ? 2 : 1
  const goTo = (next: number) => {
    if (!numPages) return
    const clamped = clamp(next, 1, numPages)
    setPage(clamped)
    setPageInput(String(clamped))
  }

  useKeydown(
    (e) => {
      if (isTypingElement(document.activeElement)) return
      if (e.key === 'ArrowLeft') goTo(page - stepSize)
      else if (e.key === 'ArrowRight') goTo(page + stepSize)
      else if (e.key === '+' || e.key === '=') setZoom((z) => clamp(+(z + 0.15).toFixed(2), 0.6, 2.2))
      else if (e.key === '-') setZoom((z) => clamp(+(z - 0.15).toFixed(2), 0.6, 2.2))
      else if (e.key === '0') setZoom(1)
    },
    open && Boolean(doc)
  )

  const secondPage = spread && page + 1 <= numPages ? page + 1 : null

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Brochure & Hồ sơ dự án"
      subtitle={
        numPages
          ? `Tài liệu PDF chính thức (${numPages} trang) • Phím ←/→ lật trang, +/- thu phóng`
          : 'Tài liệu tư vấn chính thức dự án Fenica (PDF)'
      }
      maxWidth="max-w-7xl 2xl:max-w-[90vw]"
    >
      <div
        ref={viewerRef}
        className={cn(
          'flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#060d16]/90',
          isFullscreen ? 'h-[100dvh] w-screen rounded-none border-0' : 'h-[66dvh] min-h-[320px] sm:h-[72dvh] 2xl:h-[76dvh]'
        )}
      >
        {/* PDF Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-navy-950/90 px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
          <div className="hidden items-center gap-1.5 sm:flex">
            <IconButton
              size="sm"
              active={showThumbs}
              onClick={() => setShowThumbs((v) => !v)}
              disabled={!doc}
              title="Ẩn/hiện danh sách trang"
              aria-label="Ẩn/hiện danh sách trang thu nhỏ"
              aria-pressed={showThumbs}
              className="hidden sm:inline-flex"
            >
              <PanelLeft className="h-4 w-4" aria-hidden="true" />
            </IconButton>

            <div className="hidden items-center gap-1 rounded-xl border border-white/12 bg-white/5 p-0.5 md:flex">
              <button
                type="button"
                aria-pressed={!spread}
                onClick={() => setSpread(false)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold transition active:scale-95',
                  !spread ? 'bg-gold-500 text-navy-950' : 'text-slate-300 hover:bg-white/8 hover:text-white'
                )}
              >
                <FileText className="h-3 w-3" aria-hidden="true" />
                <span>1 trang</span>
              </button>
              <button
                type="button"
                aria-pressed={spread}
                onClick={() => setSpread(true)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-bold transition active:scale-95',
                  spread ? 'bg-gold-500 text-navy-950' : 'text-slate-300 hover:bg-white/8 hover:text-white'
                )}
              >
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                <span>2 trang</span>
              </button>
            </div>
          </div>

          {/* Page jump controls */}
          <div className="flex items-center gap-1.5">
            <IconButton
              size="sm"
              onClick={() => goTo(page - stepSize)}
              disabled={!doc || page <= 1}
              aria-label="Trang trước"
              title="Trang trước (←)"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </IconButton>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const parsed = Number.parseInt(pageInput, 10)
                if (!Number.isNaN(parsed)) goTo(parsed)
                else setPageInput(String(page))
              }}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-200"
            >
              <input
                type="text"
                inputMode="numeric"
                aria-label="Số trang hiện tại"
                value={pageInput}
                disabled={!doc}
                onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))}
                onBlur={() => {
                  const parsed = Number.parseInt(pageInput, 10)
                  if (!Number.isNaN(parsed)) goTo(parsed)
                  else setPageInput(String(page))
                }}
                className="w-11 rounded-lg border border-white/15 bg-white/8 py-1 text-center text-base font-bold text-gold-300 focus:border-gold-400 sm:text-xs"
              />
              <span className="text-slate-400">/ {numPages || '—'}</span>
            </form>
            <IconButton
              size="sm"
              onClick={() => goTo(page + stepSize)}
              disabled={!doc || page + stepSize - 1 >= numPages}
              aria-label="Trang sau"
              title="Trang sau (→)"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </div>

          {/* Zoom + Fullscreen + Download */}
          <div className="flex items-center gap-1.5">
            <IconButton
              size="sm"
              onClick={() => setZoom((z) => clamp(+(z - 0.15).toFixed(2), 0.6, 2.2))}
              disabled={!doc || zoom <= 0.6}
              aria-label="Thu nhỏ"
              title="Thu nhỏ (-)"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </IconButton>
            <button
              type="button"
              onClick={() => setZoom(1)}
              disabled={!doc}
              title="Đặt lại 100% (0)"
              className="min-w-[46px] cursor-pointer rounded-lg border border-white/12 bg-white/5 px-2 py-1 text-center text-[11px] font-bold text-gold-300 transition hover:border-gold-400/50 hover:bg-white/10 active:scale-95 disabled:opacity-40"
            >
              {Math.round(zoom * 100)}%
            </button>
            <IconButton
              size="sm"
              onClick={() => setZoom((z) => clamp(+(z + 0.15).toFixed(2), 0.6, 2.2))}
              disabled={!doc || zoom >= 2.2}
              aria-label="Phóng to"
              title="Phóng to (+)"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </IconButton>

            <IconButton
              size="sm"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
              title={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
              className="hidden sm:inline-flex"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
            </IconButton>

            <a
              href={BROCHURE_PDF_URL}
              download={BROCHURE_PDF_FILENAME}
              className="btn-shimmer inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 px-3 text-[11px] font-bold text-navy-950 shadow transition hover:brightness-110 active:scale-95"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Tải PDF</span>
            </a>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          {doc && showThumbs && (
            <aside
              aria-label="Danh sách trang thu nhỏ"
              className="custom-scrollbar hidden w-36 shrink-0 flex-col gap-2 overflow-y-auto border-r border-white/10 bg-navy-950/75 p-2 sm:flex"
            >
              {Array.from({ length: numPages }, (_, i) => {
                const pNum = i + 1
                const active = pNum === page || pNum === secondPage
                return (
                  <PdfThumbnail
                    key={pNum}
                    doc={doc}
                    pageNumber={pNum}
                    active={active}
                    onSelect={() => goTo(pNum)}
                  />
                )
              })}
            </aside>
          )}

          <div
            ref={stageRef}
            className="custom-scrollbar relative flex flex-1 overflow-auto bg-[radial-gradient(circle_at_center,rgba(212,174,111,0.08),rgba(4,9,16,0.95)_70%)] p-2 sm:p-4"
          >
            {error && (
              <ErrorState
                className="m-auto"
                title="Không thể mở file PDF"
                description="Trình duyệt chưa thể tải tài liệu Brochure lúc này. Bạn có thể thử lại hoặc tải trực tiếp về máy."
                onRetry={() => setRetryKey((k) => k + 1)}
                action={
                  <a
                    href={BROCHURE_PDF_URL}
                    download={BROCHURE_PDF_FILENAME}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:border-gold-400/50 hover:bg-white/15 hover:text-gold-300 active:scale-95"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Tải file PDF
                  </a>
                }
              />
            )}

            {!error && !doc && (
              <div role="status" className="m-auto flex flex-col items-center gap-3 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-gold-300" aria-hidden="true" />
                <div className="h-1.5 w-52 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-gold-600 via-gold-300 to-gold-500 transition-[width] duration-200"
                    style={{ width: `${Math.max(10, loadPct)}%` }}
                  />
                </div>
                <p className="text-xs font-medium text-slate-300">
                  Đang tải tài liệu PDF... {loadPct > 0 ? `${loadPct}%` : ''}
                </p>
              </div>
            )}

            {!error && doc && (
              <div className="m-auto flex items-center justify-center gap-3">
                <PdfPageCanvas
                  doc={doc}
                  pageNumber={page}
                  maxWidth={secondPage ? Math.floor((stageSize.width - 12) / 2) : stageSize.width}
                  maxHeight={stageSize.height}
                  zoom={zoom}
                />
                {secondPage && (
                  <PdfPageCanvas
                    doc={doc}
                    pageNumber={secondPage}
                    maxWidth={Math.floor((stageSize.width - 12) / 2)}
                    maxHeight={stageSize.height}
                    zoom={zoom}
                  />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </SpringModal>
  )
}
