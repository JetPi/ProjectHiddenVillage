import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, X } from 'lucide-react'
import { twMerge } from 'tailwind-merge'
import { translateKey } from '@/i18n'
import { AppButton } from '@/components/ui'
import { CardAdminToggleSwitch } from '@/views/admin/components/controls'
import { CardAdminSelect } from '@/views/admin/components/controls'
import { CardAdminRemoveButton } from '@/views/admin/components/controls'
import { CardAdminChevronIcon } from '@/views/admin/components/controls'
import {
  EFFECT_DURATION_MODE_LABEL_KEYS,
  EFFECT_DURATION_MODE_OPTIONS,
  EFFECT_KIND_LABEL_KEYS,
  EFFECT_KIND_OPTIONS,
  EFFECT_TIMING_LABEL_KEYS,
  EFFECT_TIMING_OPTIONS,
  optionLabel,
  PASSIVE_MODE_LABEL_KEYS,
  PASSIVE_MODE_OPTIONS,
  RESTRICTIONS_LABEL_KEYS,
  RESTRICTIONS_OPTIONS,
  RUNTIME_EFFECT_LABEL_KEYS,
  RUNTIME_EFFECT_OPTIONS,
  TARGET_RANGE_LABEL_KEYS,
  TARGET_RANGE_OPTIONS,
} from '@/views/admin/constants'
import {
  createDefaultPassiveReevaluation,
  createDefaultTargetRule,
  isAttackNegationRuntimeEffect,
  isSummonOrTributeRuntimeEffect,
  normalizeEffectId,
  normalizeRevealRuleZone,
  parseNullableInteger,
} from '@/views/admin/utils'
import {
  CardAdminAttributeModificationsPanel,
  CardAdminChakraAdjustmentsPanel,
  CardAdminContextRulesPanel,
  CardAdminExecutionPanel,
  CardAdminFaceStateFlipsPanel,
  CardAdminFaceStateLocksPanel,
  CardAdminGainEffectPanel,
  CardAdminMoveCardActionsPanel,
  CardAdminPassiveSettingsPanel,
  CardAdminRevealCardPanel,
  CardAdminSearchCardPanel,
  CardAdminSummonCardReadinessPanel,
  CardAdminSummonSettingsPanel,
  CardAdminTargetRulesPanel,
} from '@/views/admin/components/detailPanels'
import type { ICardAdminEffectsSectionProps } from '@/views/admin/types/cardAdminDetailTypes'

export function CardAdminEffectsSection({
  parsedEffects,
  collapsedEffects,
  toggleEffectCollapsedAt,
  reorderEffect,
  removeEffectAt,
  addEffect,
  updateEffectAt,
  effectIdOptions,
  linkedEffectGroups,
  effectConditionKeywordOptions,
  effectsError,
  effectBranchErrors,
  onExportEffects,
  onImportEffects,
  canExportEffects,
  canImportEffects,
  onExportEffectAt,
}: ICardAdminEffectsSectionProps) {
  const { t } = useTranslation()
  const effectDisplayLabel = (effectId: string, effectIndex: number) => {
    const normalized = effectId.trim()
    return normalized.length > 0
      ? normalized
      : translateKey(t, 'admin.detail.sections.effectPlaceholder', { number: effectIndex + 1 })
  }
  const publishedTargetSlotNames = Array.from(
    new Set(
      parsedEffects
        .map((candidate) => candidate.targetSlotName?.trim() ?? '')
        .filter((slotName) => slotName.length > 0),
    ),
  )
  const [draggedEffectIndex, setDraggedEffectIndex] = useState<number | null>(null)
  const [dragOverEffectIndex, setDragOverEffectIndex] = useState<number | null>(null)
  const dragPreviewRef = useRef<HTMLDivElement | null>(null)

  const clearDragState = () => {
    setDraggedEffectIndex(null)
    setDragOverEffectIndex(null)
    dragPreviewRef.current?.remove()
    dragPreviewRef.current = null
  }

  const handleEffectDragStart = (event: DragEvent<HTMLSpanElement>, effectIndex: number, label: string) => {
    setDraggedEffectIndex(effectIndex)
    setDragOverEffectIndex(null)
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(effectIndex))

    const preview = document.createElement('div')
    preview.textContent = label
    preview.style.cssText = [
      'position: fixed',
      'top: -1000px',
      'left: -1000px',
      'max-width: 16rem',
      'padding: 6px 10px',
      'border: 1px solid var(--border-subtle)',
      'border-radius: 8px',
      'background: var(--surface)',
      'box-shadow: var(--panel-shadow)',
      'font-size: 11px',
      'color: var(--text-primary)',
      'white-space: nowrap',
      'overflow: hidden',
      'text-overflow: ellipsis',
    ].join(';')

    document.body.appendChild(preview)
    dragPreviewRef.current = preview
    event.dataTransfer.setDragImage(preview, 12, 14)
  }

  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.effects')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <AppButton
              type="button"
              variant="ghost"
              data-testid="admin-effects-export"
              onClick={onExportEffects}
              disabled={!canExportEffects}
            >
              {t('admin.transfer.export')}
            </AppButton>

            <AppButton
              type="button"
              variant="ghost"
              data-testid="admin-effects-import-open"
              onClick={onImportEffects}
              disabled={!canImportEffects}
            >
              {t('admin.transfer.import')}
            </AppButton>

            <AppButton
              type="button"
              variant="ghost"
              onClick={addEffect}
            >
              {t('admin.detail.sections.addEffect')}
            </AppButton>
          </div>
        </div>

        <div className="space-y-2 border-t border-[var(--border-subtle)] border-l-2 border-l-sky-500/45 pl-3 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.interlinkedEffects')}</p>
          {linkedEffectGroups.length > 0 ? (
            <div className="space-y-1">
              {linkedEffectGroups.map((group) => (
                <div
                  key={group.sourceId}
                  className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-primary)]"
                >
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 font-semibold">{group.sourceId}</span>

                  {group.onSuccessTarget ? (
                    <>
                      <span className="text-[var(--text-secondary)]">{t('admin.detail.sections.onSuccess')}</span>
                      <span className="text-[var(--text-secondary)]">-&gt;</span>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-700">{group.onSuccessTarget}</span>
                    </>
                  ) : null}

                  {group.onFailureTarget ? (
                    <>
                      <span className="text-[var(--text-secondary)]">{t('admin.detail.sections.onFailure')}</span>
                      <span className="text-[var(--text-secondary)]">-&gt;</span>
                      <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-semibold text-rose-700">{group.onFailureTarget}</span>
                    </>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">{t('admin.detail.sections.noLinkedEffects')}</p>
          )}
        </div>

        {parsedEffects.map((effect, effectIndex) => (
          <div
            key={`effect-${effectIndex}`}
            data-testid="effect-card"
            className={twMerge(
              'space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-3 shadow-sm transition-shadow',
              draggedEffectIndex === effectIndex ? 'opacity-60' : '',
              dragOverEffectIndex === effectIndex && draggedEffectIndex !== effectIndex
                ? 'border-[var(--focus-ring)] ring-2 ring-[var(--focus-ring)]/45'
                : '',
            )}
            onDragOver={(event) => {
              if (draggedEffectIndex === null || draggedEffectIndex === effectIndex) {
                return
              }

              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              setDragOverEffectIndex(effectIndex)
            }}
            onDrop={(event) => {
              event.preventDefault()

              if (draggedEffectIndex === null || draggedEffectIndex === effectIndex) {
                clearDragState()
                return
              }

              reorderEffect(draggedEffectIndex, effectIndex)
              clearDragState()
            }}
            onDragEnd={clearDragState}
          >
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1.5">
              <CardAdminRemoveButton
                onClick={() => removeEffectAt(effectIndex)}
                className="h-6 w-6 shrink-0"
                ariaLabel={t('admin.detail.sections.removeEffect')}
              />

              <input
                type="text"
                value={effect.id}
                onChange={(event) => updateEffectAt(effectIndex, (current) => ({ ...current, id: event.target.value }))}
                className="h-7 min-w-[4.5rem] flex-[1.2] rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 text-[11px] text-[var(--text-primary)]"
                placeholder={translateKey(t, 'admin.detail.sections.effectPlaceholder', { number: effectIndex + 1 })}
              />

              <div className="flex min-w-[4.5rem] flex-1 items-center gap-1">
                <Check size={12} strokeWidth={2.5} className="text-emerald-600" />
                <CardAdminSelect
                  value={effect.onSuccessEffectId ?? ''}
                  onValueChange={(value) =>
                    updateEffectAt(effectIndex, (current) => ({
                      ...current,
                      onSuccessEffectId: value.trim().length > 0 ? value : null,
                    }))}
                  className="h-7 min-w-0 px-2 py-0 text-[11px]"
                >
                  <option value="">{t('admin.detail.sections.none')}</option>
                  {effectIdOptions
                    .filter((id) => id !== normalizeEffectId(effect.id))
                    .map((idOption) => (
                      <option key={idOption} value={idOption}>{idOption}</option>
                    ))}
                </CardAdminSelect>
              </div>

              <div className="flex min-w-[4.5rem] flex-1 items-center gap-1">
                <X size={12} strokeWidth={2.5} className="text-rose-600" />
                <CardAdminSelect
                  value={effect.onFailureEffectId ?? ''}
                  onValueChange={(value) =>
                    updateEffectAt(effectIndex, (current) => ({
                      ...current,
                      onFailureEffectId: value.trim().length > 0 ? value : null,
                    }))}
                  className="h-7 min-w-0 px-2 py-0 text-[11px]"
                >
                  <option value="">{t('admin.detail.sections.none')}</option>
                  {effectIdOptions
                    .filter((id) => id !== normalizeEffectId(effect.id))
                    .map((idOption) => (
                      <option key={idOption} value={idOption}>{idOption}</option>
                    ))}
                </CardAdminSelect>
              </div>

              <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <span>{t('admin.detail.sections.chakraShort')}</span>
                <CardAdminToggleSwitch
                  checked={effect.chakraCost !== null}
                  onChange={(checked) =>
                    updateEffectAt(effectIndex, (current) => ({
                      ...current,
                      chakraCost: checked ? current.chakraCost ?? 0 : null,
                    }))}
                  ariaLabel={t('admin.detail.sections.chakraCostEnabled')}
                />
                <input
                  type="number"
                  value={effect.chakraCost ?? ''}
                  onChange={(event) => updateEffectAt(effectIndex, (current) => ({ ...current, chakraCost: parseNullableInteger(event.target.value) }))}
                  disabled={effect.chakraCost === null}
                  className="h-6 w-11 rounded border border-[var(--border-subtle)] bg-[var(--surface)] px-1 text-[11px] text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>

              <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <span>{t('admin.detail.sections.optionalShort')}</span>
                <CardAdminToggleSwitch
                  checked={effect.isOptional}
                  onChange={(checked) => updateEffectAt(effectIndex, (current) => ({ ...current, isOptional: checked }))}
                  ariaLabel={t('admin.detail.sections.optional')}
                />
              </div>

              <div className="flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                <span>{t('admin.detail.sections.subordinateShort')}</span>
                <CardAdminToggleSwitch
                  checked={effect.isSubordinate}
                  onChange={(checked) => updateEffectAt(effectIndex, (current) => ({ ...current, isSubordinate: checked }))}
                  ariaLabel={t('admin.detail.sections.isSubordinate')}
                />
              </div>

              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  data-testid="effect-export"
                  onClick={() => onExportEffectAt(effectIndex)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
                  aria-label={t('admin.transfer.effect.exportFor', {
                    id: effectDisplayLabel(effect.id, effectIndex),
                  })}
                  title={t('admin.transfer.effect.exportFor', {
                    id: effectDisplayLabel(effect.id, effectIndex),
                  })}
                >
                  <Copy size={12} strokeWidth={2.5} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleEffectCollapsedAt(effectIndex)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
                  aria-label={collapsedEffects.has(effectIndex) ? t('admin.detail.sections.expandEffect') : t('admin.detail.sections.collapseEffect')}
                  title={collapsedEffects.has(effectIndex) ? t('admin.detail.sections.expand') : t('admin.detail.sections.collapse')}
                >
                  <CardAdminChevronIcon expanded={!collapsedEffects.has(effectIndex)} className="transition-transform duration-200" />
                </button>
                <span
                  draggable
                  onDragStart={(event) =>
                    handleEffectDragStart(
                      event,
                      effectIndex,
                      `${effectDisplayLabel(effect.id, effectIndex)}${effect.runtimeEffectType ? ` · ${effect.runtimeEffectType}` : ''}`,
                    )}
                  className="inline-flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] active:cursor-grabbing"
                  aria-hidden="true"
                  title={t('admin.detail.sections.dragToReorder')}
                  data-testid="effect-drag-handle"
                >
                  <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-3.5 w-3.5">
                    <circle cx="7" cy="6" r="1.2" />
                    <circle cx="13" cy="6" r="1.2" />
                    <circle cx="7" cy="10" r="1.2" />
                    <circle cx="13" cy="10" r="1.2" />
                    <circle cx="7" cy="14" r="1.2" />
                    <circle cx="13" cy="14" r="1.2" />
                  </svg>
                </span>
              </div>
            </div>

            {!collapsedEffects.has(effectIndex) ? (
              <>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="space-y-1 md:col-span-3">
                    <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.globalRestrictions')}</label>
                    <CardAdminSelect
                      value={effect.globalRestrictions}
                      onValueChange={(value) => updateEffectAt(effectIndex, (current) => ({ ...current, globalRestrictions: value }))}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {RESTRICTIONS_OPTIONS.map((option) => (
                        <option key={option} value={option}>{optionLabel(t, RESTRICTIONS_LABEL_KEYS, option)}</option>
                      ))}
                    </CardAdminSelect>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.runtimeEffectType')}</label>
                    <CardAdminSelect
                      data-testid="effect-runtime-effect-type"
                      value={effect.runtimeEffectType}
                      onValueChange={(value) =>
                        updateEffectAt(effectIndex, (current) => {
                          const nextRuntimeEffectType = value
                          const isTributeEffect = nextRuntimeEffectType === 'Tribute'
                          const supportsTributeRole = isSummonOrTributeRuntimeEffect(nextRuntimeEffectType)
                          const hidesTargetCount = isAttackNegationRuntimeEffect(nextRuntimeEffectType)
                          const shouldEnsureRevealTargetRule = nextRuntimeEffectType === 'Reveal Card'
                          const nextTargetRules = shouldEnsureRevealTargetRule
                            && current.targetRules.rules.length === 0
                            ? [
                              {
                                ...createDefaultTargetRule(),
                                inZone: 'Hand',
                              },
                            ]
                            : current.targetRules.rules
                          const normalizedTargetRules = nextRuntimeEffectType === 'Reveal Card'
                            ? nextTargetRules.map((rule) => ({
                              ...rule,
                              inZone: normalizeRevealRuleZone(rule.inZone),
                            }))
                            : nextTargetRules

                          const nextExecutionTargetSource: string =
                            nextRuntimeEffectType === 'Reveal Card' || nextRuntimeEffectType === 'Select Targets'
                              ? 'Selected Targets'
                              : nextRuntimeEffectType === 'Lock Chakra Recovery' || hidesTargetCount
                                ? 'None'
                                : current.executionTargetSource

                          return {
                            ...current,
                            runtimeEffectType: nextRuntimeEffectType,
                            executionTargetSource: nextExecutionTargetSource,
                            // A slot name only means something for the source that owns it, so switching away
                            // drops it instead of leaving a value the authoring contract rejects.
                            targetSlotName:
                              nextExecutionTargetSource === 'Selected Targets' ? current.targetSlotName ?? null : null,
                            chainTargetSlotName:
                              nextExecutionTargetSource === 'Chain Targets' ? current.chainTargetSlotName ?? null : null,
                            suppressSummonedTargetsEffectsWhileOnField:
                              nextRuntimeEffectType === 'Summon Card'
                                ? current.suppressSummonedTargetsEffectsWhileOnField
                                : false,
                            revealTimingMode:
                              nextRuntimeEffectType === 'Reveal Card'
                                ? current.revealTimingMode
                                : 'Reveal Last',
                            revealPostConditionRuleSet:
                              nextRuntimeEffectType === 'Reveal Card'
                                ? current.revealPostConditionRuleSet
                                : null,
                            revealPostConditionRestriction:
                              nextRuntimeEffectType === 'Reveal Card'
                                ? current.revealPostConditionRestriction
                                : null,
                            revealPostConditionPredicate:
                              nextRuntimeEffectType === 'Reveal Card'
                                ? current.revealPostConditionPredicate
                                : null,
                            attributeModifications:
                              nextRuntimeEffectType === 'Change Values'
                                ? current.attributeModifications
                                : [],
                            chakraAdjustments:
                              nextRuntimeEffectType === 'Alter Resources'
                                ? current.chakraAdjustments
                                : [],
                            summonCardFlips:
                              nextRuntimeEffectType === 'Alter Resources'
                                ? current.summonCardFlips
                                : [],
                            summonCardReadiness:
                              nextRuntimeEffectType === 'Alter Resources'
                                ? current.summonCardReadiness
                                : [],
                            faceStateLocks:
                              nextRuntimeEffectType === 'Alter Resources'
                                ? current.faceStateLocks
                                : [],
                            moveCardActions:
                              nextRuntimeEffectType === 'Move Card' || nextRuntimeEffectType === 'Search Card'
                                ? current.moveCardActions
                                : [],
                            targetRules: {
                              ...current.targetRules,
                              autoSelectAllValidTargets:
                                nextRuntimeEffectType === 'Reveal Card'
                                  ? true
                                  : current.targetRules.autoSelectAllValidTargets,
                              exactTargetCount: hidesTargetCount ? null : current.targetRules.exactTargetCount,
                              minimumTargetCount: hidesTargetCount ? null : current.targetRules.minimumTargetCount,
                              maximumTargetCount: hidesTargetCount ? null : current.targetRules.maximumTargetCount,
                              tributeComposition: isTributeEffect
                                ? current.targetRules.tributeComposition
                                : null,
                              rules: normalizedTargetRules.map((rule) => (
                                supportsTributeRole
                                  ? rule
                                  : { ...rule, tributeRole: null }
                              )),
                            },
                          }
                        })}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {RUNTIME_EFFECT_OPTIONS.map((option) => (
                        <option key={option} value={option}>{optionLabel(t, RUNTIME_EFFECT_LABEL_KEYS, option)}</option>
                      ))}
                    </CardAdminSelect>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.effectType')}</label>
                    <CardAdminSelect
                      value={effect.effectType}
                      onValueChange={(value) => updateEffectAt(effectIndex, (current) => ({ ...current, effectType: value }))}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {EFFECT_KIND_OPTIONS.map((option) => (
                        <option key={option} value={option}>{optionLabel(t, EFFECT_KIND_LABEL_KEYS, option)}</option>
                      ))}
                    </CardAdminSelect>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.timing')}</label>
                    <CardAdminSelect
                      value={effect.timing}
                      onValueChange={(value) => updateEffectAt(effectIndex, (current) => ({ ...current, timing: value }))}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {EFFECT_TIMING_OPTIONS.map((option) => (
                        <option key={option} value={option}>{optionLabel(t, EFFECT_TIMING_LABEL_KEYS, option)}</option>
                      ))}
                    </CardAdminSelect>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.duration')}</label>
                    <CardAdminSelect
                      value={effect.durationMode}
                      onValueChange={(value) => updateEffectAt(effectIndex, (current) => ({ ...current, durationMode: value }))}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {EFFECT_DURATION_MODE_OPTIONS.map((option) => (
                        <option key={option} value={option}>{optionLabel(t, EFFECT_DURATION_MODE_LABEL_KEYS, option)}</option>
                      ))}
                    </CardAdminSelect>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.passiveMode')}</label>
                    <CardAdminSelect
                      value={effect.passiveMode}
                      onValueChange={(value) =>
                        updateEffectAt(effectIndex, (current) => {
                          const nextPassiveMode = value
                          const isPassiveEnabled = nextPassiveMode !== 'None'

                          return {
                            ...current,
                            passiveMode: nextPassiveMode,
                            passiveReevaluation: isPassiveEnabled
                              ? current.passiveReevaluation ?? createDefaultPassiveReevaluation()
                              : null,
                            passiveConsequences: isPassiveEnabled
                              ? (current.passiveConsequences ?? [])
                              : [],
                          }
                        })}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {PASSIVE_MODE_OPTIONS.map((option) => (
                        <option key={option} value={option}>{optionLabel(t, PASSIVE_MODE_LABEL_KEYS, option)}</option>
                      ))}
                    </CardAdminSelect>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">{t('admin.detail.sections.targetRange')}</label>
                    <CardAdminSelect
                      value={effect.targetRange}
                      onValueChange={(value) => updateEffectAt(effectIndex, (current) => ({ ...current, targetRange: value }))}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {TARGET_RANGE_OPTIONS.map((option) => (
                        <option key={option} value={option}>{optionLabel(t, TARGET_RANGE_LABEL_KEYS, option)}</option>
                      ))}
                    </CardAdminSelect>
                  </div>

                </div>

                <CardAdminExecutionPanel
                  effect={effect}
                  effectIndex={effectIndex}
                  updateEffectAt={updateEffectAt}
                  effectBranchErrors={effectBranchErrors[effectIndex]}
                  publishedTargetSlotNames={publishedTargetSlotNames}
                />

                <CardAdminTargetRulesPanel
                  effect={effect}
                  effectIndex={effectIndex}
                  updateEffectAt={updateEffectAt}
                />

                {effect.runtimeEffectType === 'Summon Card' ? (
                  <CardAdminSummonSettingsPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Reveal Card' ? (
                  <CardAdminRevealCardPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.passiveMode !== 'None' ? (
                  <CardAdminPassiveSettingsPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Gain Effect' ? (
                  <CardAdminGainEffectPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                    effectConditionKeywordOptions={effectConditionKeywordOptions}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Change Values' ? (
                  <CardAdminAttributeModificationsPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Alter Resources' ? (
                  <CardAdminChakraAdjustmentsPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Alter Resources' ? (
                  <CardAdminFaceStateFlipsPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Alter Resources' ? (
                  <CardAdminSummonCardReadinessPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Alter Resources' ? (
                  <CardAdminFaceStateLocksPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Search Card' ? (
                  <CardAdminSearchCardPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                {effect.runtimeEffectType === 'Move Card' || effect.runtimeEffectType === 'Search Card' ? (
                  <CardAdminMoveCardActionsPanel
                    effect={effect}
                    effectIndex={effectIndex}
                    updateEffectAt={updateEffectAt}
                  />
                ) : null}

                <CardAdminContextRulesPanel
                  effect={effect}
                  effectIndex={effectIndex}
                  updateEffectAt={updateEffectAt}
                />
              </>
            ) : null}
          </div>
        ))}
      </div>

      {effectsError ? (
        <p className="text-xs text-red-500">{effectsError}</p>
      ) : null}
    </div>
  )
}
