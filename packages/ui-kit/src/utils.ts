/** Join truthy class names cleanly. */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function padZero(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

export function isTypingElement(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return (el as HTMLElement).isContentEditable
}

export function isInteractiveElement(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
    return true
  }
  const role = el.getAttribute('role')
  return role === 'button' || role === 'tab' || role === 'switch' || role === 'link'
}

export function decodeHtmlEntities(html: string): string {
  if (!html) return ''
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  }
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}

export function formatDateVi(dateInput: string | Date): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export type YoutubeThumbQuality = 'mqdefault' | 'hqdefault' | 'sddefault' | 'maxresdefault'

export function getYoutubeThumb(id: string, quality: YoutubeThumbQuality = 'hqdefault'): string {
  return `https://img.youtube.com/vi/${id}/${quality}.jpg`
}

export function getYoutubeEmbedUrl(id: string, autoplay = true): string {
  const params = new URLSearchParams({
    autoplay: autoplay ? '1' : '0',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  })
  return `https://www.youtube.com/embed/${id}?${params.toString()}`
}

export function getYoutubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`
}

/** True on iOS/iPadOS Safari and visionOS Safari where `<a rel="ar">` launches native AR Quick Look (USDZ). */
export function supportsArQuickLook(): boolean {
  if (typeof document === 'undefined') return false
  try {
    const a = document.createElement('a')
    return Boolean(a.relList && typeof a.relList.supports === 'function' && a.relList.supports('ar'))
  } catch {
    return false
  }
}

/** True on iOS/iPadOS devices running a browser or in-app webview that cannot launch AR Quick Look directly. */
export function isIosNonSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (!isIos) return false
  return !supportsArQuickLook() || /CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Line\/|Zalo|Instagram/i.test(ua)
}

/** Builds an Apple AR Quick Look URL with pinch-scaling and canonical share-sheet URL enabled. */
export function getArQuickLookUrl(modelPath = '/models/project.usdz'): string {
  const params = new URLSearchParams({ allowsContentScaling: '1' })
  if (typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)) {
    params.set('canonicalWebPageURL', window.location.href)
  }
  return `${modelPath}#${params.toString()}`
}
