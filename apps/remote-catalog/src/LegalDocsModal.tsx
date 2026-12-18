import { useEffect, useMemo, useState } from 'react'
import {
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Globe,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { EmptyState, ErrorState, SkeletonCard, SpringModal, formatDateVi, padZero } from '@vr/ui-kit'
import { useWpLegalDocsQuery, type LegalDocCategory, type LegalDocument } from './api/queries'

const CATEGORY_TABS: { id: 'all' | LegalDocCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'phap_ly', label: 'Pháp lý dự án' },
  { id: 'bao_lanh', label: 'Bảo lãnh & HĐ' },
  { id: 'tu_van', label: 'Tài liệu tư vấn' },
]

const CATEGORY_BADGE: Record<LegalDocCategory, { label: string; cls: string }> = {
  phap_ly: { label: 'Pháp lý', cls: 'bg-gold-500/20 text-gold-300 ring-gold-400/40' },
  bao_lanh: { label: 'Bảo lãnh', cls: 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40' },
  tu_van: { label: 'Tư vấn', cls: 'bg-sky-500/20 text-sky-200 ring-sky-400/40' },
}

function formatFileSize(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.round(bytes / 1024)} KB`
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPhone|iPad|iPod/i.test(navigator.userAgent || '')
}

export default function LegalDocsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, isPending, isError, isFetching, refetch } = useWpLegalDocsQuery(open)
  const [category, setCategory] = useState<'all' | LegalDocCategory>('all')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [viewerMode, setViewerMode] = useState<'native' | 'google'>(() => (isIosDevice() ? 'google' : 'native'))

  const documents = data?.documents ?? []
  const filtered = useMemo(
    () => (category === 'all' ? documents : documents.filter((d) => d.category === category)),
    [documents, category]
  )

  useEffect(() => {
    if (filtered.length > 0 && !filtered.some((d) => d.id === selectedId)) {
      setSelectedId(filtered[0].id)
    }
  }, [filtered, selectedId])

  const activeDoc: LegalDocument | null =
    filtered.find((d) => d.id === selectedId) || filtered[0] || null

  const iframeSrc = activeDoc
    ? viewerMode === 'google'
      ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(activeDoc.url)}`
      : `${activeDoc.url}#view=FitH&toolbar=1`
    : ''

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Tài liệu pháp lý"
      subtitle="Đồng bộ trực tiếp từ API fenica.vn/tai-lieu-phap-ly/ — Hồ sơ công khai minh bạch"
      maxWidth="max-w-6xl 2xl:max-w-[90vw]"
    >
      {isPending && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {isError && !isPending && (
        <ErrorState
          title="Không thể tải danh mục tài liệu pháp lý"
          description="Hệ thống chưa thể kết nối tới API fenica.vn lúc này. Quý khách có thể thử lại hoặc mở trực tiếp trang gốc."
          onRetry={() => refetch()}
          action={
            <a
              href="https://fenica.vn/tai-lieu-phap-ly/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:border-gold-400/50 hover:text-gold-300 active:scale-95"
            >
              <span>Mở fenica.vn/tai-lieu-phap-ly</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          }
        />
      )}

      {!isPending && !isError && documents.length === 0 && (
        <EmptyState label="Chưa có tài liệu PDF nào được công bố." />
      )}

      {!isPending && !isError && documents.length > 0 && (
        <div className="flex flex-col gap-3">
          {/* Toolbar: category pills + sync metadata */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORY_TABS.map((tab) => {
                const count =
                  tab.id === 'all' ? documents.length : documents.filter((d) => d.category === tab.id).length
                if (tab.id !== 'all' && count === 0) return null
                const active = category === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategory(tab.id)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition active:scale-95 ${
                      active
                        ? 'bg-gold-500 text-navy-950 shadow shadow-gold-500/25'
                        : 'border border-white/12 bg-white/5 text-slate-200 hover:border-gold-400/40 hover:text-gold-300'
                    }`}
                  >
                    {tab.label} ({count})
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-300">
              <span className="hidden items-center gap-1 text-emerald-300/90 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Nguồn: fenica.vn{data?.updatedAt ? ` • Cập nhật ${formatDateVi(data.updatedAt)}` : ''}
                </span>
              </span>
              <button
                type="button"
                onClick={() => refetch()}
                disabled={isFetching}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-gold-400/50 hover:text-gold-300 active:scale-95 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{isFetching ? 'Đang đồng bộ...' : 'Làm mới'}</span>
              </button>
              <a
                href={data?.pageUrl || 'https://fenica.vn/tai-lieu-phap-ly/'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-gold-400/35 bg-gold-500/10 px-3 py-1 text-[11px] font-semibold text-gold-300 transition hover:bg-gold-500/20"
              >
                <span>Trang gốc</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Main split layout: document list + inline PDF preview */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="custom-scrollbar flex max-h-[42dvh] flex-col gap-2 overflow-y-auto pr-1 lg:col-span-5 lg:max-h-[64dvh]">
              {filtered.map((doc, idx) => {
                const isSelected = activeDoc?.id === doc.id
                const badge = CATEGORY_BADGE[doc.category]
                const sizeLabel = formatFileSize(doc.fileSizeBytes)
                return (
                  <div
                    key={doc.id}
                    className={`group flex flex-col gap-2 rounded-2xl border p-3 transition ${
                      isSelected
                        ? 'border-gold-400/70 bg-gold-500/12 shadow-[0_0_24px_rgba(232,198,116,0.12)]'
                        : 'border-white/10 bg-[#060d16]/75 hover:border-gold-400/35 hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(doc.id)}
                      className="flex w-full cursor-pointer items-start gap-3 text-left"
                    >
                      <div
                        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                          isSelected
                            ? 'border-gold-300 bg-gold-500 text-navy-950'
                            : 'border-gold-400/30 bg-navy-900 text-gold-300'
                        }`}
                      >
                        <FileText className="h-5 w-5" aria-hidden="true" />
                        <span className="absolute -right-1 -bottom-1 rounded bg-navy-950 px-1 py-0.5 font-mono text-[8px] font-black text-gold-300 ring-1 ring-gold-400/40">
                          {padZero(idx + 1)}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`inline-flex rounded-md px-1.5 py-0.5 text-[9px] font-bold ring-1 ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="text-[10px] text-slate-400">PDF{sizeLabel ? ` • ${sizeLabel}` : ''}</span>
                          <span className="text-[10px] text-slate-500">• {formatDateVi(doc.date)}</span>
                        </div>
                        <h3 className={`mt-1 text-xs font-extrabold leading-snug sm:text-sm ${isSelected ? 'text-gold-200' : 'text-white'}`}>
                          {doc.title}
                        </h3>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-300/85">{doc.subtitle}</p>
                      </div>
                    </button>

                    <div className="flex items-center justify-end gap-1.5 border-t border-white/8 pt-2 lg:hidden">
                      <a
                        href={doc.viewerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-gold-500/20 px-2.5 py-1 text-[11px] font-bold text-gold-300"
                      >
                        <FileCheck2 className="h-3 w-3" aria-hidden="true" />
                        <span>Xem PDF</span>
                      </a>
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>Tải về</span>
                      </a>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Inline PDF preview pane */}
            <div className="flex min-h-[52dvh] flex-col overflow-hidden rounded-2xl border border-white/12 bg-navy-950 lg:col-span-7 lg:min-h-[64dvh]">
              {activeDoc ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#081220] px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate text-xs font-extrabold text-gold-300 sm:text-sm">{activeDoc.title}</h4>
                      <p className="truncate text-[10px] text-slate-400">{activeDoc.subtitle}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewerMode((m) => (m === 'native' ? 'google' : 'native'))}
                        title="Chuyển trình xem PDF nếu trình duyệt không hiển thị trực tiếp"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-gold-400/40 hover:text-gold-300"
                      >
                        <Globe className="h-3 w-3" aria-hidden="true" />
                        <span>{viewerMode === 'native' ? 'Google Viewer' : 'Trình xem gốc'}</span>
                      </button>
                      <a
                        href={activeDoc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-gold-500 px-2.5 py-1.5 text-[11px] font-extrabold text-navy-950 transition hover:brightness-110"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>Mở / Tải PDF</span>
                      </a>
                      <a
                        href={activeDoc.viewerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Mở trên trang fenica.vn"
                        title="Mở trên trình xem fenica.vn"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 transition hover:border-gold-400/40 hover:text-gold-300"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                  <iframe
                    key={`${activeDoc.id}-${viewerMode}`}
                    src={iframeSrc}
                    title={activeDoc.title}
                    className="w-full flex-1 bg-slate-900"
                    loading="lazy"
                  />
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
                  Chọn một tài liệu bên trái để xem trực tuyến.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </SpringModal>
  )
}
