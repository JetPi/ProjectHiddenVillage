import i18n from '@/i18n'
import type { ICardCatalogEffectRequest } from '@/services/api/types/cardCatalog'
import {
  EMPTY_DRAFT,
  normalizeEffectForEditor,
  parseEditorPayload,
} from '@/views/admin/model/cardAdminEffectPayload'
import { createDefaultEffect } from '@/views/admin/utils/cardAdminDetailDefaultBuilders'

/** Envelope marker so a pasted blob from another feature is rejected with a clear message. */
export const CARD_EFFECTS_EXPORT_KIND = 'phv.card-effects'

/** Bump only when the payload shape changes incompatibly; newer payloads are refused. */
export const CARD_EFFECTS_EXPORT_VERSION = 1

/**
 * Envelope marker for a one-effect payload. Kept distinct from the card kind so each import dialog can
 * name the mistake when the author pastes the other one.
 */
export const CARD_EFFECT_EXPORT_KIND = 'phv.card-effect'

/** Bump only when the payload shape changes incompatibly; newer payloads are refused. */
export const CARD_EFFECT_EXPORT_VERSION = 1

export type ICardEffectsTransferSource = {
  id: string | null
  displayName: string | null
}

export type ICardEffectsImportSuccess = {
  ok: true
  conditions: string[]
  effects: ICardCatalogEffectRequest[]
  sourceCard: ICardEffectsTransferSource | null
}

export type ICardEffectsImportFailure = {
  ok: false
  message: string
}

/** Where a single imported effect lands on the destination card, and what it may link to once there. */
export type ICardEffectImportPlacement =
  | {
    mode: 'append'
    /** Effect ids already on the destination card, which decide whether a branch pointer still resolves. */
    existingEffectIds: readonly string[]
  }
  | {
    mode: 'replace'
    /** Effect ids already on the destination card, including the slot being replaced. */
    existingEffectIds: readonly string[]
    /** The slot's identity and links, kept so other effects on the card keep pointing at it. */
    replaceTarget: {
      id: string
      onSuccessEffectId: string | null
      onFailureEffectId: string | null
    }
  }

/** Everything placement changed, so the dialog can state it instead of silently mangling the payload. */
export type ICardEffectImportNotes = {
  /** Payload id that was re-keyed because the destination card already uses it. */
  rekeyedFrom: string | null
  /** Payload branch pointers dropped because the destination card has no effect with that id. */
  droppedBranchTargets: string[]
  /** Replace mode: the slot keeps its own links, so any payload links were discarded. */
  keptSlotLinks: boolean
}

export type ICardEffectImportSuccess = {
  ok: true
  effect: ICardCatalogEffectRequest
  sourceCard: ICardEffectsTransferSource | null
  notes: ICardEffectImportNotes
}

export type ICardEffectImportFailure = {
  ok: false
  message: string
}

type IJsonRecord = Record<string, unknown>

/**
 * Fields whose default is `null` still need a concrete wire type when present, otherwise a hand-edited
 * payload could swap an object for a string and crash a panel after import.
 */
const NULLABLE_EFFECT_FIELD_TYPES: Record<string, 'string' | 'number' | 'object'> = {
  onSuccessEffectId: 'string',
  onFailureEffectId: 'string',
  chakraCost: 'number',
  passiveReevaluation: 'object',
  revealPostConditionRuleSet: 'object',
  revealPostConditionRestriction: 'object',
  revealPostConditionPredicate: 'object',
  executionCondition: 'object',
}

/** Optional effect fields that are not part of `createDefaultEffect()`, so they need explicit handling. */
const OPTIONAL_EFFECT_FIELD_TYPES: Record<string, 'string' | 'stringOrNull'> = {
  targetSlotName: 'stringOrNull',
  chainTargetSlotName: 'stringOrNull',
}

const EFFECT_LIST_FIELDS: Array<keyof ICardCatalogEffectRequest> = [
  'passiveConsequences',
  'keywordModifications',
  'attributeModifications',
  'chakraAdjustments',
  'summonCardFlips',
  'summonCardReadiness',
  'faceStateLocks',
  'moveCardActions',
  'contextRules',
]

class EffectFieldError extends Error {
  readonly path: string
  readonly expected: string

  constructor(path: string, expected: string) {
    super(`${path} must be ${expected}`)
    this.path = path
    this.expected = expected
  }
}

function isJsonRecord(value: unknown): value is IJsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fail(message: string): ICardEffectsImportFailure {
  return { ok: false, message }
}

export function buildEffectsExport(input: {
  conditions: string[]
  effects: ICardCatalogEffectRequest[]
  source: { cardId?: string | null; displayName?: string | null }
}): string {
  return JSON.stringify(
    {
      kind: CARD_EFFECTS_EXPORT_KIND,
      version: CARD_EFFECTS_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      sourceCard: {
        id: input.source.cardId?.trim() || null,
        displayName: input.source.displayName?.trim() || null,
      },
      conditions: input.conditions.map((condition) => condition.trim()).filter((condition) => condition.length > 0),
      effects: input.effects,
    },
    null,
    2,
  )
}

function readSourceCard(raw: unknown): ICardEffectsTransferSource | null {
  if (!isJsonRecord(raw)) {
    return null
  }

  const id = typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id.trim() : null
  const displayName = typeof raw.displayName === 'string' && raw.displayName.trim().length > 0
    ? raw.displayName.trim()
    : null

  return id || displayName ? { id, displayName } : null
}

function assertFieldType(key: string, rawValue: unknown, defaultValue: unknown): void {
  if (defaultValue === null) {
    if (rawValue === null) {
      return
    }

    const expected = NULLABLE_EFFECT_FIELD_TYPES[key]
    if (!expected) {
      return
    }

    const matches = expected === 'object'
      ? isJsonRecord(rawValue)
      : typeof rawValue === expected

    if (!matches) {
      throw new EffectFieldError(key, expected)
    }

    return
  }

  if (Array.isArray(defaultValue)) {
    if (!Array.isArray(rawValue)) {
      throw new EffectFieldError(key, 'an array')
    }

    return
  }

  switch (typeof defaultValue) {
    case 'string':
      if (typeof rawValue !== 'string') {
        throw new EffectFieldError(key, 'a string')
      }
      return
    case 'number':
      if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
        throw new EffectFieldError(key, 'a number')
      }
      return
    case 'boolean':
      if (typeof rawValue !== 'boolean') {
        throw new EffectFieldError(key, 'a boolean')
      }
      return
    case 'object':
      if (!isJsonRecord(rawValue)) {
        throw new EffectFieldError(key, 'an object')
      }
      return
    default:
      return
  }
}

/**
 * Starts from the current defaults and overlays only the keys this client knows about: an export from a
 * client that predates a field still imports, and unknown keys never reach the editor draft or the PATCH.
 */
function mergeEffectWithDefaults(raw: IJsonRecord): ICardCatalogEffectRequest {
  const defaults = createDefaultEffect()
  const merged: IJsonRecord = { ...defaults }

  for (const key of Object.keys(defaults)) {
    if (!Object.prototype.hasOwnProperty.call(raw, key)) {
      continue
    }

    const rawValue = raw[key]
    assertFieldType(key, rawValue, (defaults as unknown as IJsonRecord)[key])
    merged[key] = rawValue
  }

  for (const [key, expected] of Object.entries(OPTIONAL_EFFECT_FIELD_TYPES)) {
    if (!Object.prototype.hasOwnProperty.call(raw, key)) {
      continue
    }

    const rawValue = raw[key]
    const matches = expected === 'stringOrNull'
      ? rawValue === null || typeof rawValue === 'string'
      : typeof rawValue === 'string'

    if (!matches) {
      throw new EffectFieldError(key, expected === 'stringOrNull' ? 'a string or null' : 'a string')
    }

    merged[key] = rawValue
  }

  return merged as unknown as ICardCatalogEffectRequest
}

function findRestrictionIssue(restriction: unknown, path: string): string | null {
  if (!isJsonRecord(restriction)) {
    return `${path} must be an object`
  }

  if (!Array.isArray(restriction.predicates)) {
    return `${path}.predicates must be an array`
  }

  return null
}

function findRuleSetIssue(ruleSet: unknown, path: string): string | null {
  if (!isJsonRecord(ruleSet)) {
    return `${path} must be an object`
  }

  if (!Array.isArray(ruleSet.restrictions)) {
    return `${path}.restrictions must be an array`
  }

  return null
}

/**
 * Guards the containers the effect panels dereference. Validation alone would not catch these, because a
 * structurally broken nested object still passes the required-field checks.
 */
function findEffectShapeIssue(effect: ICardCatalogEffectRequest): string | null {
  for (const field of EFFECT_LIST_FIELDS) {
    const list = effect[field] as unknown
    if (!Array.isArray(list)) {
      return `${String(field)} must be an array`
    }

    const brokenIndex = list.findIndex((entry) => !isJsonRecord(entry))
    if (brokenIndex >= 0) {
      return `${String(field)}[${brokenIndex}] must be an object`
    }
  }

  const targetRules = effect.targetRules as unknown
  if (!isJsonRecord(targetRules)) {
    return 'targetRules must be an object'
  }

  if (!Array.isArray(targetRules.rules)) {
    return 'targetRules.rules must be an array'
  }

  for (const [index, rule] of targetRules.rules.entries()) {
    if (!isJsonRecord(rule)) {
      return `targetRules.rules[${index}] must be an object`
    }

    const restrictionIssue = findRestrictionIssue(rule.restriction, `targetRules.rules[${index}].restriction`)
    if (restrictionIssue) {
      return restrictionIssue
    }

    if (!isJsonRecord(rule.locationSelector)) {
      return `targetRules.rules[${index}].locationSelector must be an object`
    }
  }

  if (targetRules.tributeComposition !== null && !isJsonRecord(targetRules.tributeComposition)) {
    return 'targetRules.tributeComposition must be an object or null'
  }

  for (const [index, contextRule] of effect.contextRules.entries()) {
    if (!isJsonRecord(contextRule)) {
      return `contextRules[${index}] must be an object`
    }

    for (const audience of ['player', 'opponent'] as const) {
      const condition = contextRule[audience]
      if (condition === null) {
        continue
      }

      if (!isJsonRecord(condition)) {
        return `contextRules[${index}].${audience} must be an object or null`
      }

      const requirementSet = condition.inZoneRequirements
      if (requirementSet === null) {
        continue
      }

      if (!isJsonRecord(requirementSet) || !Array.isArray(requirementSet.requirements)) {
        return `contextRules[${index}].${audience}.inZoneRequirements.requirements must be an array`
      }
    }
  }

  if (effect.passiveReevaluation !== null) {
    if (!isJsonRecord(effect.passiveReevaluation)) {
      return 'passiveReevaluation must be an object or null'
    }

    if (!Array.isArray(effect.passiveReevaluation.triggerKinds)) {
      return 'passiveReevaluation.triggerKinds must be an array'
    }
  }

  if (effect.revealPostConditionRuleSet !== null) {
    const ruleSetIssue = findRuleSetIssue(effect.revealPostConditionRuleSet, 'revealPostConditionRuleSet')
    if (ruleSetIssue) {
      return ruleSetIssue
    }
  }

  if (effect.revealPostConditionRestriction !== null) {
    const restrictionIssue = findRestrictionIssue(effect.revealPostConditionRestriction, 'revealPostConditionRestriction')
    if (restrictionIssue) {
      return restrictionIssue
    }
  }

  if (effect.executionCondition !== null && !isJsonRecord(effect.executionCondition)) {
    return 'executionCondition must be an object or null'
  }

  return null
}

function readConditions(raw: unknown, failShape: () => ICardEffectsImportFailure): string[] | ICardEffectsImportFailure {
  if (raw === undefined || raw === null) {
    return []
  }

  if (!Array.isArray(raw)) {
    return failShape()
  }

  const conditions: string[] = []

  for (const entry of raw) {
    if (typeof entry !== 'string') {
      return failShape()
    }

    const normalized = entry.trim()
    if (normalized.length > 0 && !conditions.includes(normalized)) {
      conditions.push(normalized)
    }
  }

  return conditions
}

function shapeFailure(): ICardEffectsImportFailure {
  return fail(i18n.t('admin.transfer.errors.shape'))
}

function effectShapeMessage(index: number, id: string, path: string): string {
  return id.trim().length > 0
    ? i18n.t('admin.transfer.errors.effectShapeWithId', { index: index + 1, id, path })
    : i18n.t('admin.transfer.errors.effectShape', { index: index + 1, path })
}

/** A bare object only counts as an effect when it carries at least one key the editor owns. */
function looksLikeEffect(candidate: IJsonRecord): boolean {
  const knownKeys = new Set([
    ...Object.keys(createDefaultEffect() as unknown as IJsonRecord),
    ...Object.keys(OPTIONAL_EFFECT_FIELD_TYPES),
  ])

  return Object.keys(candidate).some((key) => knownKeys.has(key))
}

type ITransferPayloadShape =
  | {
    ok: true
    kind: 'card'
    rawEffects: unknown[]
    conditions: string[]
    rawSourceCard: unknown
  }
  | {
    ok: true
    kind: 'effect'
    rawEffect: unknown
    rawSourceCard: unknown
  }
  | ICardEffectsImportFailure

/**
 * The payload itself says what it is: a card export (replaces every condition and effect) or one effect
 * (which the author then places inside the dialog). Resolving the shape here keeps one paste field.
 */
function resolveTransferPayloadShape(parsed: unknown): ITransferPayloadShape {
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return fail(i18n.t('admin.transfer.errors.noContent'))
    }

    if (parsed.length === 1) {
      return { ok: true, kind: 'effect', rawEffect: parsed[0], rawSourceCard: undefined }
    }

    return {
      ok: true,
      kind: 'card',
      rawEffects: parsed,
      conditions: [],
      rawSourceCard: undefined,
    }
  }

  if (!isJsonRecord(parsed)) {
    return shapeFailure()
  }

  const kind = 'kind' in parsed ? parsed.kind : undefined
  if (kind !== undefined && kind !== CARD_EFFECT_EXPORT_KIND && kind !== CARD_EFFECTS_EXPORT_KIND) {
    return fail(i18n.t('admin.transfer.errors.kind'))
  }

  if ('version' in parsed && parsed.version !== undefined) {
    if (typeof parsed.version !== 'number' || !Number.isFinite(parsed.version)) {
      return shapeFailure()
    }

    const maxVersion = kind === CARD_EFFECT_EXPORT_KIND
      ? CARD_EFFECT_EXPORT_VERSION
      : CARD_EFFECTS_EXPORT_VERSION

    if (parsed.version > maxVersion) {
      return fail(i18n.t('admin.transfer.errors.newerVersion'))
    }
  }

  const rawSourceCard = 'sourceCard' in parsed ? parsed.sourceCard : undefined

  if (kind === CARD_EFFECT_EXPORT_KIND) {
    if (!('effect' in parsed)) {
      return fail(i18n.t('admin.transfer.errors.noEffect'))
    }

    return { ok: true, kind: 'effect', rawEffect: parsed.effect, rawSourceCard }
  }

  const isCardShape = kind === CARD_EFFECTS_EXPORT_KIND || 'effects' in parsed || 'conditions' in parsed

  if (isCardShape) {
    const rawEffects = 'effects' in parsed ? parsed.effects : undefined

    if (!Array.isArray(rawEffects)) {
      return shapeFailure()
    }

    const conditions = readConditions(
      'conditions' in parsed ? parsed.conditions : undefined,
      shapeFailure,
    )

    if (!Array.isArray(conditions)) {
      return conditions
    }

    return { ok: true, kind: 'card', rawEffects, conditions, rawSourceCard }
  }

  if (!looksLikeEffect(parsed)) {
    return shapeFailure()
  }

  return { ok: true, kind: 'effect', rawEffect: parsed, rawSourceCard }
}

export type ICardEffectsTransferResult =
  | {
    ok: true
    kind: 'card'
    conditions: string[]
    effects: ICardCatalogEffectRequest[]
    sourceCard: ICardEffectsTransferSource | null
  }
  | {
    ok: true
    kind: 'effect'
    effect: ICardCatalogEffectRequest
    sourceCard: ICardEffectsTransferSource | null
  }
  | ICardEffectsImportFailure

/**
 * One parser for both flows. A card export is validated end to end here; a single effect is only
 * normalized, because it is valid once the author has chosen where on the card it lands.
 */
export function parseEffectsTransferPayload(rawPayload: string): ICardEffectsTransferResult {
  const trimmed = rawPayload.trim()

  if (trimmed.length === 0) {
    return fail(i18n.t('admin.transfer.errors.empty'))
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return fail(i18n.t('admin.transfer.errors.invalidJson'))
  }

  const shape = resolveTransferPayloadShape(parsed)
  if (!shape.ok) {
    return shape
  }

  if (shape.kind === 'effect') {
    const normalized = normalizeImportedEffect(shape.rawEffect)
    if (!normalized.ok) {
      return normalized
    }

    return {
      ok: true,
      kind: 'effect',
      effect: normalized.effect,
      sourceCard: readSourceCard(shape.rawSourceCard),
    }
  }

  const effects: ICardCatalogEffectRequest[] = []

  for (const [index, candidate] of shape.rawEffects.entries()) {
    if (!isJsonRecord(candidate)) {
      return fail(effectShapeMessage(index, '', 'the effect entry'))
    }

    let merged: ICardCatalogEffectRequest

    try {
      merged = mergeEffectWithDefaults(candidate)
    } catch (error) {
      const path = error instanceof EffectFieldError ? error.message : 'the effect entry'
      return fail(effectShapeMessage(
        index,
        typeof candidate.id === 'string' ? candidate.id : '',
        path,
      ))
    }

    const shapeIssue = findEffectShapeIssue(merged)
    if (shapeIssue) {
      return fail(effectShapeMessage(index, merged.id, shapeIssue))
    }

    effects.push(normalizeEffectForEditor(merged))
  }

  if (effects.length === 0 && shape.conditions.length === 0) {
    return fail(i18n.t('admin.transfer.errors.noContent'))
  }

  const validation = parseEditorPayload({
    ...EMPTY_DRAFT,
    conditions: shape.conditions,
    effects,
  })

  if (!validation.payload) {
    const branchMessages = Object.keys(validation.errors.effectBranches)
      .sort((left, right) => Number(left) - Number(right))
      .flatMap((key) => validation.errors.effectBranches[Number(key)] ?? [])

    const messages = [
      validation.errors.conditions,
      validation.errors.effects,
      ...branchMessages,
    ].filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)

    return fail(messages.length > 0
      ? messages.join(' ')
      : i18n.t('admin.transfer.errors.validation'))
  }

  return {
    ok: true,
    kind: 'card',
    conditions: validation.payload.conditions,
    effects,
    sourceCard: readSourceCard(shape.rawSourceCard),
  }
}

export function buildEffectExport(input: {
  effect: ICardCatalogEffectRequest
  source: { cardId?: string | null; displayName?: string | null }
}): string {
  return JSON.stringify(
    {
      kind: CARD_EFFECT_EXPORT_KIND,
      version: CARD_EFFECT_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      sourceCard: {
        id: input.source.cardId?.trim() || null,
        displayName: input.source.displayName?.trim() || null,
      },
      effect: input.effect,
    },
    null,
    2,
  )
}

/** Suffixes `-2`, `-3`, ... until the id is free, so an appended import never duplicates an existing one. */
function uniqueEffectId(desiredId: string, takenIds: ReadonlySet<string>): string {
  const base = desiredId.trim()

  if (base.length === 0 || !takenIds.has(base)) {
    return base
  }

  let suffix = 2
  while (takenIds.has(`${base}-${suffix}`)) {
    suffix += 1
  }

  return `${base}-${suffix}`
}

function normalizeEffectIdSet(ids: readonly string[]): Set<string> {
  return new Set(
    ids
      .map((id) => id.trim())
      .filter((id) => id.length > 0),
  )
}

/**
 * Decides what the imported effect looks like once it is in the destination draft: its id and its branch
 * pointers, both of which are card-local and would otherwise point at effects the card does not have.
 */
export function placeImportedEffect(
  effect: ICardCatalogEffectRequest,
  placement: ICardEffectImportPlacement,
): { effect: ICardCatalogEffectRequest; notes: ICardEffectImportNotes } {
  const payloadId = effect.id.trim()
  const payloadBranchTargets = [effect.onSuccessEffectId, effect.onFailureEffectId]
    .map((target) => target?.trim() ?? '')
    .filter((target) => target.length > 0)

  if (placement.mode === 'replace') {
    const slotId = placement.replaceTarget.id.trim()
    const finalId = slotId.length > 0
      ? slotId
      : uniqueEffectId(payloadId, normalizeEffectIdSet(placement.existingEffectIds))

    return {
      effect: {
        ...effect,
        id: finalId,
        onSuccessEffectId: placement.replaceTarget.onSuccessEffectId,
        onFailureEffectId: placement.replaceTarget.onFailureEffectId,
      },
      notes: {
        rekeyedFrom: payloadId.length > 0 && payloadId !== finalId ? payloadId : null,
        droppedBranchTargets: payloadBranchTargets,
        keptSlotLinks: true,
      },
    }
  }

  const takenIds = normalizeEffectIdSet(placement.existingEffectIds)
  const finalId = uniqueEffectId(payloadId, takenIds)
  const droppedBranchTargets: string[] = []

  const resolveBranchTarget = (target: string | null | undefined): string | null => {
    const normalizedTarget = target?.trim() ?? ''

    if (normalizedTarget.length === 0) {
      return null
    }

    if (normalizedTarget === finalId || !takenIds.has(normalizedTarget)) {
      droppedBranchTargets.push(normalizedTarget)
      return null
    }

    return normalizedTarget
  }

  return {
    effect: {
      ...effect,
      id: finalId,
      onSuccessEffectId: resolveBranchTarget(effect.onSuccessEffectId),
      onFailureEffectId: resolveBranchTarget(effect.onFailureEffectId),
    },
    notes: {
      rekeyedFrom: payloadId.length > 0 && payloadId !== finalId ? payloadId : null,
      droppedBranchTargets,
      keptSlotLinks: false,
    },
  }
}

/** Normalizes one pasted effect exactly like a server-returned one; placement and validation come later. */
function normalizeImportedEffect(
  raw: unknown,
): { ok: true; effect: ICardCatalogEffectRequest } | ICardEffectsImportFailure {
  if (!isJsonRecord(raw)) {
    return shapeFailure()
  }

  let merged: ICardCatalogEffectRequest

  try {
    merged = mergeEffectWithDefaults(raw)
  } catch (error) {
    const path = error instanceof EffectFieldError ? error.message : 'the effect entry'
    return fail(effectShapeMessage(0, typeof raw.id === 'string' ? raw.id : '', path))
  }

  const shapeIssue = findEffectShapeIssue(merged)
  if (shapeIssue) {
    return fail(effectShapeMessage(0, merged.id, shapeIssue))
  }

  return { ok: true, effect: normalizeEffectForEditor(merged) }
}

/**
 * Places a parsed effect on the destination card and validates it there. Placement runs before validation,
 * so the validated effect is exactly the one the dialog promises to drop into the draft.
 */
export function placeAndValidateImportedEffect(
  effect: ICardCatalogEffectRequest,
  placement: ICardEffectImportPlacement,
): { ok: true; effect: ICardCatalogEffectRequest; notes: ICardEffectImportNotes } | ICardEffectsImportFailure {
  const placementResult = placeImportedEffect(effect, placement)
  const placedEffect = placementResult.effect

  const validation = parseEditorPayload(
    { ...EMPTY_DRAFT, conditions: [], effects: [placedEffect] },
    { externalEffectIds: placement.existingEffectIds },
  )

  if (!validation.payload) {
    const messages = [
      validation.errors.effects,
      ...(validation.errors.effectBranches[0] ?? []),
    ].filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)

    return fail(messages.length > 0
      ? messages.join(' ')
      : i18n.t('admin.transfer.errors.validation'))
  }

  return {
    ok: true,
    effect: placedEffect,
    notes: placementResult.notes,
  }
}
