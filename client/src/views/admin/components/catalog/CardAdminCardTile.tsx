import { useTranslation } from 'react-i18next'
import { translateKey } from '@/i18n'
import {
  CardArtHoverPreviewOverlay,
  CardImage,
  CARD_ART_ASPECT_CLASS,
  CARD_ART_IMAGE_CLASS,
  CARD_SIZES,
  useCardArtHoverPreview,
} from '@/components/ui/cards'
import type { ICardAdminCardTileProps } from '@/views/admin/types/cardAdminViewTypes'
import { resolveDeckCardColorStyling } from '@/views/admin/utils/deckCardColorStyles'

export function CardAdminCardTile({
  card,
  isSelected,
  onSelect,
  selectedCount,
  maxCopies,
  onAdd,
  onRemove,
}: ICardAdminCardTileProps) {
  const { t } = useTranslation()
  const [previewTriggerRef, hoverPreview] = useCardArtHoverPreview<HTMLButtonElement>()

  const isQuantityMode = onAdd !== undefined
  const copyCount = selectedCount ?? 0
  const exceedsCopyLimit = isQuantityMode && maxCopies !== undefined && copyCount > maxCopies

  const colorStyling = resolveDeckCardColorStyling(card.color)
  const isMarked = isSelected || (isQuantityMode && copyCount > 0)

  const handleActivate = () => {
    if (isQuantityMode) {
      onAdd?.(card.id)
      return
    }

    onSelect(card.id)
  }

  return (
    <>
      <div
        className="relative"
        data-testid="catalog-card-tile"
        data-card-id={card.id}
        data-card-color={card.color}
        data-color-tone={colorStyling.tone}
        data-marked={isMarked ? 'true' : undefined}
        data-copy-count={isQuantityMode ? copyCount : undefined}
      >
        <button
          ref={previewTriggerRef}
          type="button"
          onClick={handleActivate}
          onMouseEnter={hoverPreview.onPointerEnter}
          onMouseLeave={hoverPreview.onPointerLeave}
          onFocus={hoverPreview.onPointerEnter}
          onBlur={hoverPreview.onPointerLeave}
          className={`w-full rounded-xl border p-2 text-left transition-colors ${isMarked
              ? 'border-[var(--button-primary-bg)] shadow-[0_0_0_1px_var(--button-primary-bg)]'
              : colorStyling.outlineClassName
            } ${colorStyling.surfaceClassName} ${isMarked ? '' : colorStyling.hoverClassName}`}
        >
          <div className="space-y-2">
            <div className={`${CARD_ART_ASPECT_CLASS} w-full overflow-hidden rounded-lg border bg-[var(--surface-muted)] ${colorStyling.mediaBorderClassName}`}>
              <CardImage
                card={card}
                variant="board"
                sizes={CARD_SIZES.adminThumb}
                alt={translateKey(t, 'admin.catalog.cardArtAlt', { name: card.displayName })}
                loading="lazy"
                decoding="async"
                className={CARD_ART_IMAGE_CLASS}
                fallbackLabel={card.displayName}
              />
            </div>

            <div className="space-y-1 px-1 pb-1">
              <p className={`line-clamp-1 text-sm font-semibold ${colorStyling.primaryTextClassName}`}>
                {card.displayName}
              </p>
              <div className={`flex flex-row items-center justify-between text-xs ${colorStyling.secondaryTextClassName}`}>
                <p className={`text-xs ${colorStyling.secondaryTextClassName}`}>{card.type}</p>
                <p className={`text-xs ${colorStyling.secondaryTextClassName}`}>{card.id}</p>
              </div>
            </div>
          </div>
        </button>

        {isQuantityMode && copyCount > 0 ? (
          <>
            <span
              aria-hidden="true"
              data-testid="catalog-card-copy-count"
              className={`pointer-events-none absolute left-1 top-1 inline-flex min-w-6 items-center justify-center rounded-full border px-1.5 py-0.5 text-[11px] font-semibold shadow-sm ${exceedsCopyLimit
                  ? 'border-[var(--button-primary-bg)] bg-[var(--button-primary-bg)] text-[var(--button-primary-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-primary)]'
                }`}
            >
              {copyCount}
            </span>

            {onRemove ? (
              <button
                type="button"
                onClick={() => onRemove(card.id)}
                data-testid="catalog-card-remove-copy"
                aria-label={translateKey(t, 'admin.decks.cards.removeCopyOf', { name: card.displayName })}
                className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] text-sm font-semibold text-[var(--text-primary)] shadow-sm transition-colors hover:bg-[var(--surface-hover)]"
              >
                −
              </button>
            ) : null}
          </>
        ) : null}
      </div>

      <CardArtHoverPreviewOverlay
        isVisible={hoverPreview.isVisible}
        position={hoverPreview.position}
      >
        <CardImage
          card={card}
          variant="preview"
          sizes={CARD_SIZES.adminTile}
          alt={translateKey(t, 'admin.catalog.cardArtPreviewAlt', { name: card.displayName })}
          loading="lazy"
          decoding="async"
          className={CARD_ART_IMAGE_CLASS}
          fallbackLabel={card.displayName}
        />
      </CardArtHoverPreviewOverlay>
    </>
  )
}
