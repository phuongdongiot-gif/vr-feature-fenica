import { Crosshair, Minus, Plus, RotateCcw } from 'lucide-react'
import { IconButton } from './AsyncState'
import { cn } from './utils'

interface ZoomControlsProps {
  onZoomIn: () => void
  onZoomOut: () => void
  onReset: () => void
  onCenter?: () => void
  centerLabel?: string
  className?: string
}

/**
 * Unified floating vertical zoom/pan control dock for interactive maps and blueprints.
 * Stops pointerdown/click propagation so pressing a button never triggers pan/drag gestures.
 */
export function ZoomControls({
  onZoomIn,
  onZoomOut,
  onReset,
  onCenter,
  centerLabel = 'Định vị trung tâm',
  className,
}: ZoomControlsProps) {
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'glass-surface absolute top-3 right-3 z-20 flex flex-col items-center gap-1 rounded-xl p-1',
        className
      )}
    >
      <IconButton size="sm" onClick={onZoomIn} aria-label="Phóng to" title="Phóng to">
        <Plus className="h-4 w-4" aria-hidden="true" />
      </IconButton>
      <IconButton size="sm" onClick={onZoomOut} aria-label="Thu nhỏ" title="Thu nhỏ">
        <Minus className="h-4 w-4" aria-hidden="true" />
      </IconButton>
      {onCenter && (
        <IconButton
          size="sm"
          onClick={onCenter}
          aria-label={centerLabel}
          title={centerLabel}
          className="text-gold-300 hover:bg-gold-500/20"
        >
          <Crosshair className="h-4 w-4" aria-hidden="true" />
        </IconButton>
      )}
      <IconButton size="sm" onClick={onReset} aria-label="Đặt lại góc nhìn" title="Đặt lại góc nhìn">
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
      </IconButton>
    </div>
  )
}
