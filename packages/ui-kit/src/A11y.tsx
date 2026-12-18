import { useEffect } from 'react'
import { Globals } from '@react-spring/web'
import { Accessibility, Contrast, Keyboard, Sparkles } from 'lucide-react'
import { SpringModal } from './SpringModal'

/**
 * Keyboard-only skip navigation links (pmndrs/WCAG 2.1 AA pattern).
 */
export function SkipLinks({
  links = [
    { href: '#vr-viewport', label: 'Bỏ qua tới không gian 3D' },
    { href: '#vr-hotspots', label: 'Bỏ qua tới các điểm tương tác' },
    { href: '#vr-dock', label: 'Bỏ qua tới thanh điều hướng' },
  ],
}: {
  links?: { href: string; label: string }[]
}) {
  return (
    <div className="sr-only focus-within:not-sr-only focus-within:fixed focus-within:top-3 focus-within:left-3 focus-within:z-[300] focus-within:flex focus-within:flex-col focus-within:gap-1.5">
      {links.map((link) => (
        <a
          key={link.href}
          href={link.href}
          className="cursor-pointer rounded-xl border border-gold-300 bg-navy-950/98 px-3.5 py-2 text-xs font-bold text-gold-300 shadow-2xl transition hover:bg-gold-500 hover:text-navy-950"
        >
          {link.label}
        </a>
      ))}
    </div>
  )
}

/**
 * Dual screen-reader live region mirroring @react-three/a11y's <A11yAnnouncer />
 * without relying on React 18 / Zustand v3 internals.
 */
export function A11yAnnouncer({
  polite,
  assertive,
}: {
  polite: string
  assertive: string
}) {
  return (
    <div className="sr-only">
      <div role="status" aria-live="polite" aria-atomic="true">
        {polite}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true">
        {assertive}
      </div>
    </div>
  )
}

/**
 * Syncs OS prefers-reduced-motion & prefers-contrast preferences with CSS data attributes
 * and @react-spring/web Globals.assign({ skipAnimation }).
 */
export function A11yUserPreferences({
  reducedMotion,
  highContrast,
  onSystemChange,
}: {
  reducedMotion: boolean
  highContrast: boolean
  onSystemChange: (prefs: { reducedMotion?: boolean; highContrast?: boolean }) => void
}) {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const mqContrast = window.matchMedia('(prefers-contrast: more)')

    const handleMotion = () => onSystemChange({ reducedMotion: mqMotion.matches })
    const handleContrast = () => onSystemChange({ highContrast: mqContrast.matches })

    handleMotion()
    handleContrast()

    mqMotion.addEventListener?.('change', handleMotion)
    mqContrast.addEventListener?.('change', handleContrast)
    return () => {
      mqMotion.removeEventListener?.('change', handleMotion)
      mqContrast.removeEventListener?.('change', handleContrast)
    }
  }, [onSystemChange])

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.reducedMotion = reducedMotion ? 'true' : 'false'
    }
    Globals.assign({ skipAnimation: reducedMotion })
  }, [reducedMotion])

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.highContrast = highContrast ? 'true' : 'false'
    }
  }, [highContrast])

  return null
}

const SHORTCUT_GROUPS: { title: string; items: { keys: string[]; label: string }[] }[] = [
  {
    title: 'Điều khiển góc nhìn 360°',
    items: [
      { keys: ['W', 'A', 'S', 'D'], label: 'Xoay camera lên / trái / xuống / phải' },
      { keys: ['←', '↑', '↓', '→'], label: 'Xoay camera bằng phím mũi tên' },
      { keys: ['+'], label: 'Phóng to góc nhìn (Zoom in)' },
      { keys: ['-'], label: 'Thu nhỏ góc nhìn (Zoom out)' },
      { keys: ['R'], label: 'Đặt lại hướng nhìn mặc định' },
      { keys: ['Space'], label: 'Bật / tắt tự động xoay' },
    ],
  },
  {
    title: 'Điều hướng & hiển thị',
    items: [
      { keys: ['1'], label: 'Chế độ Thực Tế (Flycam 360°)' },
      { keys: ['2'], label: 'Chế độ 3D Toàn cảnh & Tiện ích' },
      { keys: ['3'], label: 'Căn hộ mẫu 1PN+' },
      { keys: ['4'], label: 'Căn hộ mẫu 2PN' },
      { keys: ['H'], label: 'Ẩn / hiện điểm tương tác (Hotspot)' },
      { keys: ['M'], label: 'Bật / tắt nhạc nền' },
      { keys: ['Tab'], label: 'Di chuyển giữa các điểm tương tác' },
      { keys: ['Esc'], label: 'Đóng hộp thoại / menu đang mở' },
      { keys: ['?'], label: 'Mở / đóng bảng phím tắt này' },
    ],
  },
]

export function KeyboardShortcutsModal({
  open,
  onClose,
  reducedMotion,
  highContrast,
  onToggleReducedMotion,
  onToggleHighContrast,
}: {
  open: boolean
  onClose: () => void
  reducedMotion: boolean
  highContrast: boolean
  onToggleReducedMotion: () => void
  onToggleHighContrast: () => void
}) {
  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Phím tắt & Trợ năng"
      subtitle="Hỗ trợ điều khiển bằng bàn phím, trình đọc màn hình và tùy chọn hiển thị"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          {SHORTCUT_GROUPS.map((group) => (
            <section
              key={group.title}
              aria-label={group.title}
              className="rounded-2xl border border-white/10 bg-[#060d16]/70 p-4"
            >
              <h3 className="mb-3 flex items-center gap-2 text-xs font-bold tracking-wider text-gold-300 uppercase">
                <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{group.title}</span>
              </h3>
              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li key={item.label} className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-200">{item.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className="min-w-[24px] rounded-md border border-gold-400/35 bg-white/10 px-1.5 py-0.5 text-center font-mono text-[10px] font-bold text-gold-300"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <section
          aria-label="Tùy chọn trợ năng"
          className="rounded-2xl border border-white/10 bg-[#060d16]/70 p-4"
        >
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold tracking-wider text-gold-300 uppercase">
            <Accessibility className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tùy chọn hiển thị & trợ năng</span>
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={onToggleReducedMotion}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                reducedMotion
                  ? 'border-gold-400 bg-gold-500/15 text-white hover:bg-gold-500/20'
                  : 'border-white/12 bg-white/5 text-slate-200 hover:border-gold-400/45 hover:bg-white/8'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-gold-300" aria-hidden="true" />
                <div>
                  <div className="text-xs font-bold">Giảm chuyển động</div>
                  <div className="text-[10px] text-slate-300">Tắt hiệu ứng mượt, nhịp xung & tự xoay</div>
                </div>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  reducedMotion ? 'bg-gold-500 text-navy-950' : 'bg-white/10 text-slate-300'
                }`}
              >
                {reducedMotion ? 'Bật' : 'Tắt'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={highContrast}
              onClick={onToggleHighContrast}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                highContrast
                  ? 'border-gold-400 bg-gold-500/15 text-white hover:bg-gold-500/20'
                  : 'border-white/12 bg-white/5 text-slate-200 hover:border-gold-400/45 hover:bg-white/8'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Contrast className="h-4 w-4 text-gold-300" aria-hidden="true" />
                <div>
                  <div className="text-xs font-bold">Tương phản cao</div>
                  <div className="text-[10px] text-slate-300">Tăng độ rõ viền, nền nút & vòng focus</div>
                </div>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                  highContrast ? 'bg-gold-500 text-navy-950' : 'bg-white/10 text-slate-300'
                }`}
              >
                {highContrast ? 'Bật' : 'Tắt'}
              </span>
            </button>
          </div>
        </section>
      </div>
    </SpringModal>
  )
}
