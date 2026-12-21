import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

/**
 * The enlarged card art panel every hover uses: the admin catalogue tile, the art picker and the art source
 * dialog. One size and one placement rule, so reading a card's printed description is the same everywhere.
 */
export const CARD_ART_HOVER_PREVIEW_WIDTH_PX = 320
export const CARD_ART_HOVER_PREVIEW_HEIGHT_PX = 448
const SCREEN_PADDING_PX = 12
const SIDE_GAP_PX = 14
/** Long enough that sweeping the pointer across a grid does not flash panels. */
const SHOW_DELAY_MS = 380

export type ICardArtHoverPreviewPosition = {
  top: number
  left: number
}

export type ICardArtHoverPreviewState = {
  isVisible: boolean
  position: ICardArtHoverPreviewPosition
  onPointerEnter: () => void
  onPointerLeave: () => void
}

/**
 * Shows a larger rendering of a card next to its thumbnail after a short dwell. Positioning is read at hover
 * time, because the trigger can move between renders (scrolling, reflow, a dialog re-centring).
 *
 * Returned as a tuple so the trigger ref stays separate from the render state.
 */
export function useCardArtHoverPreview<T extends HTMLElement>(): [
  RefObject<T | null>,
  ICardArtHoverPreviewState,
] {
  const [isVisible, setIsVisible] = useState(false)
  const [position, setPosition] = useState<ICardArtHoverPreviewPosition>({
    top: SCREEN_PADDING_PX,
    left: SCREEN_PADDING_PX,
  })
  const triggerRef = useRef<T | null>(null)
  const showTimeoutRef = useRef<number | null>(null)

  const clearPendingShow = useCallback(() => {
    if (showTimeoutRef.current === null) {
      return
    }

    window.clearTimeout(showTimeoutRef.current)
    showTimeoutRef.current = null
  }, [])

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) {
      return
    }

    const rect = trigger.getBoundingClientRect()
    const canPlaceToRight =
      rect.right + SIDE_GAP_PX + CARD_ART_HOVER_PREVIEW_WIDTH_PX <= window.innerWidth - SCREEN_PADDING_PX
    const nextLeft = canPlaceToRight
      ? rect.right + SIDE_GAP_PX
      : Math.max(SCREEN_PADDING_PX, rect.left - CARD_ART_HOVER_PREVIEW_WIDTH_PX - SIDE_GAP_PX)

    const centeredTop = rect.top + rect.height / 2 - CARD_ART_HOVER_PREVIEW_HEIGHT_PX / 2
    const highestTop = Math.max(
      SCREEN_PADDING_PX,
      window.innerHeight - CARD_ART_HOVER_PREVIEW_HEIGHT_PX - SCREEN_PADDING_PX,
    )
    const nextTop = Math.min(Math.max(SCREEN_PADDING_PX, centeredTop), highestTop)

    setPosition({ top: nextTop, left: nextLeft })
  }, [])

  const onPointerEnter = useCallback(() => {
    clearPendingShow()
    updatePosition()

    showTimeoutRef.current = window.setTimeout(() => {
      setIsVisible(true)
      showTimeoutRef.current = null
    }, SHOW_DELAY_MS)
  }, [clearPendingShow, updatePosition])

  const onPointerLeave = useCallback(() => {
    clearPendingShow()
    setIsVisible(false)
  }, [clearPendingShow])

  useEffect(() => () => clearPendingShow(), [clearPendingShow])

  return [
    triggerRef,
    {
      isVisible,
      position,
      onPointerEnter,
      onPointerLeave,
    },
  ]
}
