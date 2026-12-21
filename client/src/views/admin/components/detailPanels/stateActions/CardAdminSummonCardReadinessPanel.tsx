import { useTranslation } from 'react-i18next'
import { AppButton } from '@/components/ui'
import { CardAdminSelect } from '@/views/admin/components/controls'
import { CardAdminRemoveButton } from '@/views/admin/components/controls'
import {
  optionLabel,
  SUMMON_CARD_READINESS_OPERATION_LABEL_KEYS,
  SUMMON_CARD_READINESS_OPERATION_OPTIONS,
  TARGET_RANGE_LABEL_KEYS,
  TARGET_RANGE_OPTIONS,
} from '@/views/admin/constants'
import type { ICardAdminSummonCardReadinessPanelProps } from '@/views/admin/types/cardAdminDetailTypes'
import { createDefaultSummonCardReadiness } from '@/views/admin/utils'
import { CardAdminChevronIcon } from '@/views/admin/components/controls'

/**
 * "Stand the summon card back up": an Alter Resources payload that readies a player's summon card so they can
 * normal summon again this turn. The audience is the row's target range, the same way chakra adjustments pick
 * theirs, so a self-scoped row needs no target selection.
 */
export function CardAdminSummonCardReadinessPanel({
  effect,
  effectIndex,
  updateEffectAt,
}: ICardAdminSummonCardReadinessPanelProps) {
  const { t } = useTranslation()

  return (
    <details className="group border-t border-[var(--border-subtle)] border-l-2 border-l-amber-500/55 pl-3 pt-3">
      <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
        <span>{t('admin.panels.summonCardReadiness.title')}</span>
        <CardAdminChevronIcon rotateOnOpen />
      </summary>

      <div className="mt-3 grid grid-cols-1 gap-3">
        <p className="text-[11px] text-[var(--text-muted)]">{t('admin.panels.summonCardReadiness.help')}</p>

        <div className="flex justify-end">
          <AppButton
            type="button"
            variant="ghost"
            data-testid="summon-card-readiness-add"
            onClick={() =>
              updateEffectAt(effectIndex, (current) => ({
                ...current,
                summonCardReadiness: [...current.summonCardReadiness, createDefaultSummonCardReadiness()],
              }))}
          >
            {t('admin.panels.summonCardReadiness.add')}
          </AppButton>
        </div>

        {effect.summonCardReadiness.map((readiness, readinessIndex) => (
          <div
            key={`summon-card-readiness-${readinessIndex}`}
            data-testid="summon-card-readiness-row"
            className="grid grid-cols-1 gap-3 border-l-2 border-l-amber-500/30 pl-3 sm:grid-cols-3"
          >
            <CardAdminSelect
              value={readiness.targetRange}
              onValueChange={(value) =>
                updateEffectAt(effectIndex, (current) => ({
                  ...current,
                  summonCardReadiness: current.summonCardReadiness.map((row, index) =>
                    index === readinessIndex ? { ...row, targetRange: value } : row),
                }))}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              {TARGET_RANGE_OPTIONS.map((option) => (
                <option key={option} value={option}>{optionLabel(t, TARGET_RANGE_LABEL_KEYS, option)}</option>
              ))}
            </CardAdminSelect>

            <CardAdminSelect
              value={readiness.operation}
              onValueChange={(value) =>
                updateEffectAt(effectIndex, (current) => ({
                  ...current,
                  summonCardReadiness: current.summonCardReadiness.map((row, index) =>
                    index === readinessIndex ? { ...row, operation: value } : row),
                }))}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              {SUMMON_CARD_READINESS_OPERATION_OPTIONS.map((option) => (
                <option key={option} value={option}>{optionLabel(t, SUMMON_CARD_READINESS_OPERATION_LABEL_KEYS, option)}</option>
              ))}
            </CardAdminSelect>

            <CardAdminRemoveButton
              onClick={() =>
                updateEffectAt(effectIndex, (current) => ({
                  ...current,
                  summonCardReadiness: current.summonCardReadiness.filter((_, index) => index !== readinessIndex),
                }))}
              className="inline-flex h-10 w-10 items-center justify-center self-stretch rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]"
              ariaLabel={t('admin.panels.summonCardReadiness.remove')}
            />
          </div>
        ))}
      </div>
    </details>
  )
}
