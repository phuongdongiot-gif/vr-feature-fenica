import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { ProjectedPin } from '@vr/contracts'
import { pinDomRegistry, pinRegistryListeners, useAppStore } from '@vr/state'

const tmpVec = new THREE.Vector3()

function setPinVisible(el: HTMLElement, visible: boolean, keepFocusable: boolean) {
  if (keepFocusable) {
    // Keep nav/scene buttons reachable via Tab so focusing one can pan the camera to it
    // (never set aria-hidden="true" on an ancestor of a focusable button)
    el.style.visibility = 'visible'
    el.dataset.offscreen = visible ? 'false' : 'true'
    el.removeAttribute('aria-hidden')
  } else {
    el.style.visibility = visible ? 'visible' : 'hidden'
    el.setAttribute('aria-hidden', visible ? 'false' : 'true')
  }
}

export function HotspotProjector({ pins }: { pins: ProjectedPin[] }) {
  const { camera, size, invalidate } = useThree()

  useEffect(() => {
    invalidate()
    // Follow-up rAF ensures pins mounted in the sibling DOM overlay (after R3F reconciler) get projected
    const raf = requestAnimationFrame(() => invalidate())
    const onPinMount = () => invalidate()
    pinRegistryListeners.add(onPinMount)
    return () => {
      cancelAnimationFrame(raf)
      pinRegistryListeners.delete(onPinMount)
    }
  }, [pins, size.width, size.height, invalidate])

  useFrame(() => {
    const store = useAppStore.getState()
    if (store.xrMode !== 'none') return
    const halfW = size.width * 0.5
    const halfH = size.height * 0.5
    const isMobile = size.width < 640
    const placedLandmarks: { x: number; y: number }[] = []
    const focusedPinId = store.focusedPinId

    const marginX = isMobile ? 64 : 76
    const navMarginX = isMobile ? 22 : 40
    const rightGuard = isMobile ? 68 : 68
    const navRightGuard = isMobile ? 38 : 68
    const topGuard = isMobile ? 68 : 86
    const bottomGuard = isMobile ? 118 : 138
    const minDx = isMobile ? 115 : 132
    const minDy = isMobile ? 38 : 40

    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i]
      const el = pinDomRegistry.get(pin.id)
      if (!el) continue

      const isNav = pin.kind === 'nav'
      const isFocused = pin.id === focusedPinId

      tmpVec.set(pin.position[0], pin.position[1], pin.position[2])
      tmpVec.project(camera)

      if (tmpVec.z > 1 || tmpVec.z < -1) {
        setPinVisible(el, false, isNav)
        continue
      }

      const x = tmpVec.x * halfW + halfW
      const y = -tmpVec.y * halfH + halfH

      if (pin.kind === 'landmark') {
        if (
          x < marginX ||
          x > size.width - Math.max(marginX, rightGuard) ||
          y < topGuard ||
          y > size.height - bottomGuard
        ) {
          setPinVisible(el, false, false)
          continue
        }
        if (!isFocused) {
          let overlaps = false
          for (let j = 0; j < placedLandmarks.length; j++) {
            const p = placedLandmarks[j]
            if (Math.abs(x - p.x) < minDx && Math.abs(y - p.y) < minDy) {
              overlaps = true
              break
            }
          }
          if (overlaps) {
            setPinVisible(el, false, false)
            continue
          }
        }
        placedLandmarks.push({ x, y })
      } else if (pin.kind === 'unit') {
        if (x < 24 || x > size.width - 24 || y < 24 || y > size.height - 96) {
          setPinVisible(el, false, false)
          continue
        }
      } else {
        if (
          !isFocused &&
          (x < navMarginX || x > size.width - navRightGuard || y < topGuard || y > size.height - bottomGuard)
        ) {
          setPinVisible(el, false, true)
          continue
        }
      }

      setPinVisible(el, true, isNav)
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    }
  })

  return null
}
