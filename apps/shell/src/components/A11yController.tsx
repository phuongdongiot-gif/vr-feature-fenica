import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  A11yAnnouncer,
  A11yUserPreferences,
  KeyboardShortcutsModal,
  isInteractiveElement,
  isTypingElement,
  useKeydown,
} from '@vr/ui-kit'
import { useAppStore, useShallow, type ActiveModal, type AppMode } from '@vr/state'
import { ROOM_BY_ID } from '@vr/data-fenica'

const MODE_LABELS: Record<AppMode, string> = {
  reality: 'Chế độ Thực Tế Flycam 360 độ',
  virtual: 'Chế độ VIEW Toàn cảnh và Tiện ích',
  'apartment-1pn': 'Căn hộ mẫu 1 phòng ngủ cộng',
  'apartment-2pn': 'Căn hộ mẫu 2 phòng ngủ',
  location: 'Sơ đồ vị trí',
}

const MODAL_LABELS: Record<Exclude<ActiveModal, null>, string> = {
  overview: 'Tổng quan dự án',
  floorplan: 'Mặt bằng tầng',
  gallery: 'Thư viện hình ảnh',
  map: 'Vị trí và Bản đồ',
  news: 'Tin tức',
  video: 'Video giới thiệu',
  utilities: 'Tiện ích dự án',
  brochure: 'Brochure dự án',
  legal: 'Tài liệu pháp lý',
  blueprint: 'Hạ tầng khu vực',
  guide: 'Hướng dẫn sử dụng',
}

export function A11yController() {
  const navigate = useNavigate()
  const [live, setLive] = useState({ polite: '', assertive: '' })

  const {
    announcement,
    reducedMotion,
    highContrast,
    shortcutsOpen,
    setShortcutsOpen,
    setSystemA11yPrefs,
    setReducedMotionOverride,
    setHighContrastOverride,
  } = useAppStore(
    useShallow((s) => ({
      announcement: s.announcement,
      reducedMotion: s.reducedMotion,
      highContrast: s.highContrast,
      shortcutsOpen: s.shortcutsOpen,
      setShortcutsOpen: s.setShortcutsOpen,
      setSystemA11yPrefs: s.setSystemA11yPrefs,
      setReducedMotionOverride: s.setReducedMotionOverride,
      setHighContrastOverride: s.setHighContrastOverride,
    }))
  )

  // Forward Zustand announcements synchronously into SR-only live regions
  // (alternating trailing ZWSP ensures identical consecutive messages are re-announced)
  useEffect(() => {
    if (!announcement) return
    const text = announcement.nonce % 2 === 1 ? `${announcement.message}\u200B` : announcement.message
    setLive((prev) =>
      announcement.politeness === 'assertive'
        ? { ...prev, assertive: text }
        : { ...prev, polite: text }
    )
  }, [announcement])

  // Single store subscriber for semantic navigation, viewport aria-label, & toggle transitions
  useEffect(() => {
    const syncViewportLabel = (s: ReturnType<typeof useAppStore.getState>) => {
      const el = document.getElementById('vr-viewport')
      if (!el) return
      const label =
        s.mode === 'reality'
          ? `Không gian 360 độ thực tế Fenica — ${s.realitySceneId === 'scene-2' ? 'View tầng 22' : 'Toàn cảnh'}. Dùng chuột hoặc phím mũi tên, WASD để xoay, cộng trừ để phóng to thu nhỏ, nhấn dấu hỏi để xem phím tắt.`
          : s.mode === 'virtual'
            ? `Không gian 3D Fenica — ${ROOM_BY_ID[s.virtualRoomId]?.name ?? s.virtualRoomId}.`
            : s.mode.startsWith('apartment')
              ? `Căn hộ mẫu Fenica — ${ROOM_BY_ID[s.apartmentRoomId]?.name ?? s.apartmentRoomId}.`
              : 'Sơ đồ vị trí dự án Fenica.'
      el.setAttribute('aria-label', label)
    }

    syncViewportLabel(useAppStore.getState())

    return useAppStore.subscribe((state, prev) => {
      const announce = state.announce
      if (
        state.mode !== prev.mode ||
        state.realitySceneId !== prev.realitySceneId ||
        state.virtualRoomId !== prev.virtualRoomId ||
        state.apartmentRoomId !== prev.apartmentRoomId
      ) {
        syncViewportLabel(state)
      }
      if (state.mode !== prev.mode) {
        announce(`Đã chuyển sang ${MODE_LABELS[state.mode]}`)
      }
      if (state.realitySceneId !== prev.realitySceneId) {
        announce(
          state.realitySceneId === 'scene-2'
            ? 'Đã chuyển sang góc nhìn tầng 22'
            : 'Đã chuyển sang góc nhìn toàn cảnh'
        )
      }
      if (state.virtualRoomId !== prev.virtualRoomId && state.mode === 'virtual') {
        announce(`Đã chuyển tới ${ROOM_BY_ID[state.virtualRoomId]?.name ?? state.virtualRoomId}`)
      }
      if (state.apartmentRoomId !== prev.apartmentRoomId && state.mode.startsWith('apartment')) {
        announce(`Đã chuyển tới ${ROOM_BY_ID[state.apartmentRoomId]?.name ?? state.apartmentRoomId}`)
      }
      if (state.activeModal !== prev.activeModal) {
        if (state.activeModal) announce(`Đã mở hộp thoại ${MODAL_LABELS[state.activeModal]}`)
        else if (prev.activeModal) announce('Đã đóng hộp thoại')
      }
      if (state.autoRotate !== prev.autoRotate) {
        announce(state.autoRotate ? 'Đã bật tự động xoay' : 'Đã tắt tự động xoay')
      }
      if (state.showHotspots !== prev.showHotspots) {
        announce(state.showHotspots ? 'Đã hiện điểm tương tác' : 'Đã ẩn điểm tương tác')
      }
      if (state.showModel3D !== prev.showModel3D) {
        announce(state.showModel3D ? 'Đã hiện khối nhà 3D' : 'Đã ẩn khối nhà 3D')
      }
      if (state.isMuted !== prev.isMuted) {
        announce(state.isMuted ? 'Đã tắt nhạc nền' : 'Đã bật nhạc nền')
      }
    })
  }, [])

  // Global keyboard shortcuts (disabled when typing in inputs or when a catalog modal is open)
  useKeydown((e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (isTypingElement(document.activeElement)) return

    const state = useAppStore.getState()

    if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
      e.preventDefault()
      if (state.activeModal) return
      state.toggleShortcuts()
      return
    }

    if (state.activeModal !== null || state.shortcutsOpen) return

    switch (e.key) {
      case 'r':
      case 'R':
        e.preventDefault()
        state.triggerResetCamera()
        state.announce('Đã đặt lại hướng nhìn mặc định')
        break
      case ' ':
        if (isInteractiveElement(document.activeElement)) return
        e.preventDefault()
        if (state.reducedMotion) {
          state.announce('Đang bật chế độ giảm chuyển động, không thể tự động xoay')
        } else {
          state.toggleAutoRotate()
        }
        break
      case 'h':
      case 'H':
        e.preventDefault()
        state.toggleHotspots()
        break
      case 'm':
      case 'M':
        e.preventDefault()
        state.toggleMuted()
        break
      case '1':
        e.preventDefault()
        navigate('/')
        break
      case '2':
        e.preventDefault()
        navigate('/3d')
        break
      case '3':
        e.preventDefault()
        navigate('/can-ho/1pn')
        break
      case '4':
        e.preventDefault()
        navigate('/can-ho/2pn')
        break
    }
  })

  return (
    <>
      <A11yUserPreferences
        reducedMotion={reducedMotion}
        highContrast={highContrast}
        onSystemChange={setSystemA11yPrefs}
      />
      <A11yAnnouncer polite={live.polite} assertive={live.assertive} />
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        reducedMotion={reducedMotion}
        highContrast={highContrast}
        onToggleReducedMotion={() => {
          const next = !reducedMotion
          setReducedMotionOverride(next)
          useAppStore.getState().announce(next ? 'Đã bật chế độ giảm chuyển động' : 'Đã tắt chế độ giảm chuyển động')
        }}
        onToggleHighContrast={() => {
          const next = !highContrast
          setHighContrastOverride(next)
          useAppStore.getState().announce(next ? 'Đã bật chế độ tương phản cao' : 'Đã tắt chế độ tương phản cao')
        }}
      />
    </>
  )
}
