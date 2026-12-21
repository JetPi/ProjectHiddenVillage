import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CARD_ART_ASPECT_CLASS } from '@/components/ui/cards/constants'
import type { ICardArtHoverPreviewPosition } from '@/components/ui/cards/useCardArtHoverPreview'

export type ICardArtHoverPreviewOverlayProps = {
  isVisible: boolean
  position: ICardArtHoverPreviewPosition
  children: ReactNode
}

/**
 * The portalled panel the hover preview draws into. It sits above the admin dialogs (`z-[60]`), so a preview
 * triggered from inside a modal is not dimmed behind its backdrop, and it never takes pointer events, so
 * hovering it cannot end the hover that opened it.
 */
export function CardArtHoverPreviewOverlay({
  isVisible,
  position,
  children,
}: ICardArtHoverPreviewOverlayProps) {
  if (!isVisible || typeof document === 'undefined') {
    return null
  }

  return createPortal(
    <div
      className="pointer-events-none fixed z-[70]"
      style={{ top: position.top, left: position.left }}
      aria-hidden="true"
      data-testid="card-art-hover-preview"
    >
      <div className="w-80 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-2 shadow-2xl">
        <div className={`${CARD_ART_ASPECT_CLASS} w-full overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)]`}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
