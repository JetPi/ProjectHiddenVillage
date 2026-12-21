import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormLabel, FormSelect } from '@/components/forms'
import { translateKey } from '@/i18n'
import {
  placeAndValidateImportedEffect,
  parseEffectsTransferPayload,
} from '@/views/admin/model/cardAdminEffectTransfer'
import { normalizeEffectId } from '@/views/admin/utils'
import { CardAdminEffectImportDialogShell } from './CardAdminEffectImportDialogShell'
import type { ICardAdminEffectsImportDialogProps } from '@/views/admin/types/cardAdminDetailTypes'
import type { ICardEffectImportPlacement } from '@/views/admin/model/cardAdminEffectTransfer'

const APPEND_DESTINATION = 'append'

type IEffectDestination = number | typeof APPEND_DESTINATION

export function CardAdminEffectsImportDialog({
  isOpen,
  currentCardId,
  draftEffects,
  onClose,
  onImportEffects,
  onImportEffect,
}: ICardAdminEffectsImportDialogProps) {
  const { t } = useTranslation()
  const [payload, setPayload] = useState('')
  const [effectDestination, setEffectDestination] = useState<IEffectDestination>(APPEND_DESTINATION)

  const parsed = useMemo(() => parseEffectsTransferPayload(payload), [payload])
  const hasPayload = payload.trim().length > 0

  const normalizedDestination = useMemo<IEffectDestination>(() => {
    if (effectDestination === APPEND_DESTINATION) {
      return APPEND_DESTINATION
    }

    return effectDestination >= 0 && effectDestination < draftEffects.length
      ? effectDestination
      : APPEND_DESTINATION
  }, [draftEffects.length, effectDestination])

  const placement = useMemo<ICardEffectImportPlacement | null>(() => {
    if (!parsed.ok || parsed.kind !== 'effect') {
      return null
    }

    const existingEffectIds = draftEffects
      .map((effect) => normalizeEffectId(effect.id))
      .filter((id) => id.length > 0)

    if (normalizedDestination === APPEND_DESTINATION) {
      return { mode: 'append', existingEffectIds }
    }

    const targetEffect = draftEffects[normalizedDestination]
    if (!targetEffect) {
      return null
    }

    return {
      mode: 'replace',
      existingEffectIds,
      replaceTarget: {
        id: normalizeEffectId(targetEffect.id),
        onSuccessEffectId: targetEffect.onSuccessEffectId ?? null,
        onFailureEffectId: targetEffect.onFailureEffectId ?? null,
      },
    }
  }, [draftEffects, normalizedDestination, parsed])

  const effectOutcome = useMemo(() => {
    if (!parsed.ok || parsed.kind !== 'effect' || !placement) {
      return null
    }

    return placeAndValidateImportedEffect(parsed.effect, placement)
  }, [parsed, placement])

  const destinationOptions = useMemo(() => [
    { value: 'append', label: t('admin.transfer.effect.destinationAppend') },
    ...draftEffects.map((effect, index) => {
      const normalizedId = normalizeEffectId(effect.id)

      return {
        value: String(index),
        label: t('admin.transfer.effect.destinationReplace', {
          id: normalizedId.length > 0
            ? normalizedId
            : translateKey(t, 'admin.detail.sections.effectPlaceholder', { number: index + 1 }),
        }),
      }
    }),
  ], [draftEffects, t])

  const sourceCard = parsed.ok ? parsed.sourceCard : null
  const normalizedCurrentCardId = currentCardId?.trim() ?? ''
  const sourceIsDifferentCard = !!sourceCard?.id
    && normalizedCurrentCardId.length > 0
    && sourceCard.id !== normalizedCurrentCardId

  const errorMessage = !hasPayload
    ? null
    : !parsed.ok
      ? parsed.message
      : effectOutcome && !effectOutcome.ok
        ? effectOutcome.message
        : null

  const canConfirm = parsed.ok && (parsed.kind === 'card' || !!effectOutcome?.ok)
  const isEffectPayload = parsed.ok && parsed.kind === 'effect'
  const isReplacing = isEffectPayload && normalizedDestination !== APPEND_DESTINATION

  const confirmLabel = isEffectPayload
    ? (isReplacing ? t('admin.transfer.effect.confirmReplace') : t('admin.transfer.effect.confirmAppend'))
    : t('admin.transfer.confirm')

  const handleConfirm = () => {
    if (!parsed.ok) {
      return
    }

    if (parsed.kind === 'card') {
      onImportEffects({
        ok: true,
        conditions: parsed.conditions,
        effects: parsed.effects,
        sourceCard: parsed.sourceCard,
      })
    } else if (effectOutcome?.ok) {
      onImportEffect(
        {
          ok: true,
          effect: effectOutcome.effect,
          sourceCard: parsed.sourceCard,
          notes: effectOutcome.notes,
        },
        normalizedDestination,
      )
    } else {
      return
    }

    onClose()
  }

  return (
    <CardAdminEffectImportDialogShell
      isOpen={isOpen}
      testIdPrefix="admin-effects-import"
      title={t('admin.transfer.dialogTitle')}
      body={t('admin.transfer.dialogBody')}
      label={t('admin.transfer.label')}
      placeholder={t('admin.transfer.placeholder')}
      payload={payload}
      onPayloadChange={setPayload}
      controls={isEffectPayload ? (
        <div className="mt-3">
          <FormLabel htmlFor="card-effects-import-target">
            {t('admin.transfer.effect.destinationLabel')}
          </FormLabel>
          <FormSelect
            id="card-effects-import-target"
            value={normalizedDestination === APPEND_DESTINATION ? 'append' : String(normalizedDestination)}
            options={destinationOptions}
            onValueChange={(value) => {
              setEffectDestination(value === 'append' ? APPEND_DESTINATION : Number(value))
            }}
          />
        </div>
      ) : null}
      error={errorMessage}
      confirmLabel={confirmLabel}
      canConfirm={canConfirm}
      onConfirm={handleConfirm}
      onClose={onClose}
      summary={parsed.ok ? (
        parsed.kind === 'card' ? (
          <>
            <p className="text-[11px] text-[var(--text-muted)]">
              {t('admin.transfer.summary', {
                effects: parsed.effects.length,
                conditions: parsed.conditions.length,
              })}
            </p>

            {sourceCard ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                {t('admin.transfer.sourceCard', {
                  name: sourceCard.displayName ?? '-',
                  id: sourceCard.id ?? '-',
                })}
              </p>
            ) : null}

            {sourceIsDifferentCard ? (
              <p className="text-[11px] text-[var(--text-muted)]">{t('admin.transfer.sourceCardUnknown')}</p>
            ) : null}
          </>
        ) : effectOutcome?.ok ? (
          <>
            <p className="text-[11px] text-[var(--text-muted)]">
              {t('admin.transfer.effect.summary', {
                id: effectOutcome.effect.id,
                type: effectOutcome.effect.runtimeEffectType,
              })}
            </p>

            {sourceCard ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                {t('admin.transfer.sourceCard', {
                  name: sourceCard.displayName ?? '-',
                  id: sourceCard.id ?? '-',
                })}
              </p>
            ) : null}

            {sourceIsDifferentCard ? (
              <p className="text-[11px] text-[var(--text-muted)]">{t('admin.transfer.effect.sourceCardUnknown')}</p>
            ) : null}

            {effectOutcome.notes.rekeyedFrom ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                {t('admin.transfer.effect.rekeyed', {
                  from: effectOutcome.notes.rekeyedFrom,
                  id: effectOutcome.effect.id,
                })}
              </p>
            ) : null}

            {effectOutcome.notes.keptSlotLinks ? (
              <p className="text-[11px] text-[var(--text-muted)]">{t('admin.transfer.effect.keptSlotLinks')}</p>
            ) : null}

            {effectOutcome.notes.droppedBranchTargets.length > 0 ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                {t('admin.transfer.effect.droppedLinks', {
                  count: effectOutcome.notes.droppedBranchTargets.length,
                  targets: effectOutcome.notes.droppedBranchTargets.join(', '),
                })}
              </p>
            ) : null}
          </>
        ) : null
      ) : null}
    />
  )
}
