# Alter Resources: Ready Summon Card

## Goal

Add an Alter Resources payload that readies (restands) a player's summon card in the current turn, so an
authored card can give its controller a second normal summon (or ready the opponent's, for a mirror
effect). Today the flag is only set by the Refresh phase:
[`GamePhaseStateService.OnEnterRefreshPhase()`](server/Engine/Services/GamePhaseStateService.cs:289) writes it
`true`, and a normal summon writes it `false` at
[`InMemoryGameInstanceRegistry.cs`](server/Engine/Services/InMemoryGameInstanceRegistry.cs:3729). No runtime
effect touches `SummonCardReadyByPlayerId` ([`GameState.cs`](server/Models/Game/GameState.cs:61)).

Scope: one new Alter Resources list, reusing the existing `TargetRange` resolution and the existing
`AlterResourcesEffect` execute path. No new runtime effect type, no change to summoning or the Refresh phase.

## Payload contract

New `EffectSpec` member:

```csharp
public sealed class SummonCardReadinessSpec
{
    public EffectTargetRange TargetRange { get; set; } = EffectTargetRange.Self;
    public SummonCardReadinessOperation Operation { get; set; } = SummonCardReadinessOperation.Ready;
}

public enum SummonCardReadinessOperation
{
    /// Turns the target players' summon card ready so they can normal summon again this turn.
    Ready,
}
```

- `EffectSpec.SummonCardReadiness` (`IReadOnlyList<SummonCardReadinessSpec>`), default empty, next to
  `SummonCardFlips` and `FaceStateLocks`.
- Wire shape, camelCase like every other list: `"summonCardReadiness": [{ "targetRange": "Self", "operation": "Ready" }]`.
- Requests already carry `EffectSpec` ([`UpdateCardEffectsRequest`](server/Models/Api/CardCatalogRequests.cs:199),
  [`CreateCardRequest`](server/Models/Api/CardCatalogRequests.cs:231)), so no request DTO changes.
- One-value operation enum on purpose, mirroring `FaceStateLockOperation`, so a future `Rest` direction can be
  authored without a second list.

## Engine behaviour

`Ready` sets `state.SetSummonCardReady(player.PlayerId, true)` for each player resolved by
[`EffectTargetRangePlayers.Resolve()`](server/Api/Services/Games/Effects/Targeting/EffectTargetRangePlayers.cs:12)
with the row's `TargetRange` (Self = acting player, Opponent = the other one, Any = both), and adds those
players to `affectedPlayerIds` so the existing `EmitMutation` broadcasts the new state. The client already
renders the flag through `isSummonCardReady` ([`ResourceSummonCard`](client/src/components/ui/game/ResourceSummonCard.tsx:11)),
and both gates that read it - the hand action
([`GameStateResponseMapper.HandActions.cs`](server/Api/Services/Games/GameStateResponseMapper.HandActions.cs:38))
and the submit path ([`InMemoryGameInstanceRegistry.cs`](server/Engine/Services/InMemoryGameInstanceRegistry.cs:3697)) -
pick the change up with no further work.

- Idempotent: readying an already-ready summon card succeeds and changes nothing, like recovering chakra at
  the pool ceiling.
- Activation gate (`SummonCardReadinessRules`): an effect whose *whole* payload is summon-card readiness and that
  leads nowhere else (no chakra adjustment, flip or face-state lock, no `OnSuccessEffectId` /
  `OnFailureEffectId`) is refused while every targeted player's summon card is already ready - the chip is
  published disabled with "Your summon card is already ready." and a direct submit throws the same reason. A
  readiness row that rides along with another payload, or a node that branches on into a chain, keeps its
  activation: the readiness part is a silent no-op so the rest of that action still resolves. The gate lives in
  the mapper (`EvaluateEffectAvailability`), the registry target responses and the ability/support submit
  guards, the same shape `ChakraRecoveryRules` uses for Recovery.
- Instantaneous: no duration mode. Non-instant durations stay limited to face-state locks by the existing
  rule at [`GameRequestValidators.cs`](server/Api/Validation/GameRequestValidators.cs:529); nothing here needs
  a temporary effect record.
- Redo needs no change: [`GameStateSnapshot`](server/Engine/Services/GameStateSnapshot.cs:77) already clones
  `SummonCardReadyByPlayerId`, so taking a move back restores the flag.
- Gameplay note to document in the panel help: a second summon is only bounded by the effect's own
  `Once Per Turn` restriction, so the canonical authoring is a once-per-turn support.

## Design

### 1. Server model and engine

- [`EffectSpec.cs`](server/Models/Cards/EffectSpec.cs:131): add `SummonCardReadinessSpec` beside
  `SummonCardFlipSpec`, the `SummonCardReadinessOperation` enum beside the other effect enums, and the
  `SummonCardReadiness` list on `EffectSpec`.
- [`AlterResourcesEffect.cs`](server/Api/Services/Games/Effects/CardEffects/Resources/AlterResourcesEffect.cs:32):
  - the "requires at least one payload" guards in `CanExecute` and `Execute` also accept a
    `SummonCardReadiness` row, and the message names it;
  - `CanExecute` rejects an undefined operation (defensive; the validator is the primary gate);
  - `Execute` applies each row after the chakra adjustments and before the flip loop, reusing the same
    `EffectTargetRangePlayers.Resolve` pattern, and records the players for `EmitMutation`.
- [`InterruptAttackEffect.CreateImplicitAttackTargetSpec()`](server/Api/Services/Games/Effects/CardEffects/Control/InterruptAttackEffect.cs:142):
  copy `SummonCardReadiness` with the other payload lists, so an attack-negation node cannot lose it.
- [`SupportActivationNormalizer.cs`](server/Api/Services/Games/Effects/Support/SupportActivationNormalizer.cs:148):
  - add `SummonCardReadiness` to `hasOwnStatePayload` and to the "every row is Self" chain in
    `IsOwnStateEffect`, so a self-scoped readiness node authored as Selected Targets with no target rules is
    normalised selection-free instead of failing with "No valid targets available";
  - add `SummonCardReadiness.Count == 0` to the `IsOwnLeaderOnlyModification` exclusions.
- Response mapping: new `CardCatalogSummonCardReadinessResponse(string TargetRange, string Operation)`,
  added to [`CardCatalogEffectResponse`](server/Models/Api/CardCatalogRequests.cs:37) and mapped with
  `SplitPascalCase` in [`CardMappingService`](server/Api/Services/Card/CardMappingService.cs:689) and
  [`DeckService`](server/Api/Services/Deck/DeckService.cs:674) (both use named arguments, so inserting the
  field next to `SummonCardFlips` is safe).

### 2. Validation

All in [`GameRequestValidators.cs`](server/Api/Validation/GameRequestValidators.cs:570), next to the
face-state rules:

- `RuleForEach(effect => effect.SummonCardReadiness)` child rules: `TargetRange` must be Self, Opponent or Any;
  `Operation` must be `Ready`.
- Only Alter Resources: `RuntimeEffectType == AlterResources || SummonCardReadiness.Count == 0`
  ("Summon-card readiness can only be set for Alter Resources runtime effects.").
- No duplicate rows: `(TargetRange, Operation)` pairs must be unique, mirroring the face-state lock rule.
- [`LockChakraRecovery`](server/Api/Validation/GameRequestValidators.cs:544) "carries no other payload": add
  `SummonCardReadiness.Count == 0`.

`CreateCardRequest` is validated through the same validator,
[`CardCatalogValidators.ToEffectsPatch`](server/Api/Validation/CardCatalogValidators.cs:69), so a create and
an edit cannot disagree.

### 3. Admin UI

- Types: `ICardCatalogSummonCardReadinessRequest` and `summonCardReadiness` on
  [`ICardCatalogEffectRequest`](client/src/services/api/types/cardCatalog.ts:169); matching response type and
  field on [`ICardCatalogEffectResponse`](client/src/types/cardCatalog.ts:183).
- Defaults: `createDefaultSummonCardReadiness()` and `summonCardReadiness: []` in
  [`cardAdminDetailDefaultBuilders.ts`](client/src/views/admin/utils/cardAdminDetailDefaultBuilders.ts:17);
  the hand-written effect fixtures in [`e2e/helpers/multiplayer/fixtures.ts`](e2e/helpers/multiplayer/fixtures.ts:98)
  gain `summonCardReadiness: []`.
- New `CardAdminSummonCardReadinessPanel.tsx` in `detailPanels/stateActions`, modelled on
  [`CardAdminChakraAdjustmentsPanel`](client/src/views/admin/components/detailPanels/stateActions/CardAdminChakraAdjustmentsPanel.tsx:16):
  a `<details>` section with an Add button and one row per entry (`TargetRange` select, `Operation` select
  with the single Ready option, remove button). Props type in `cardAdminDetailTypes.ts`, exported from
  `detailPanels/index.ts`.
- [`CardAdminEffectsSection`](client/src/views/admin/components/detailSections/CardAdminEffectsSection.tsx:639)
  renders the panel when `runtimeEffectType === 'Alter Resources'`, next to the chakra adjustments and
  face-state panels, and clears `summonCardReadiness` when the runtime effect type is switched away from
  Alter Resources (the same branch that clears `summonCardFlips`).
- Constants: `SUMMON_CARD_READINESS_OPERATION_OPTIONS` and its label-key map in
  `runtimeModificationOptions.ts`; i18n keys `admin.panels.summonCardReadiness.*` and
  `admin.options.summonCardReadinessOperation.ready`.
- Effect transfer: add `'summonCardReadiness'` to `EFFECT_LIST_FIELDS` in
  [`cardAdminEffectTransfer.ts`](client/src/views/admin/model/cardAdminEffectTransfer.ts:108), so a malformed
  imported payload is refused before it can reach the panel. `normalizeEffectForSave` passes the list through
  unchanged.

## Flow

```mermaid
flowchart TD
    A[Author picks Alter Resources] --> B[Summon Card Readiness panel]
    B --> C[Row: TargetRange Self Opponent Any plus Operation Ready]
    C --> D[Save PATCH or create]
    D --> E[Validator rules for Alter Resources]
    E --> F[EffectSpec stored in EffectsJson]
    F --> G[Effect resolves during play]
    G --> H[EffectTargetRangePlayers Resolve]
    H --> I[SetSummonCardReady true]
    I --> J[EmitMutation broadcasts state]
    J --> K[Summon action enabled again this turn]
```

## Files touched

- `server/Models/Cards/EffectSpec.cs` - spec class, list, operation enum
- `server/Models/Cards/enums/EffectEnums.cs` - `SummonCardReadinessOperation`
- `server/Api/Services/Games/Effects/CardEffects/Resources/AlterResourcesEffect.cs` - payload guard, can-execute, execute
- `server/Api/Services/Games/Effects/CardEffects/Control/InterruptAttackEffect.cs` - copy the payload
- `server/Api/Services/Games/Effects/Support/SupportActivationNormalizer.cs` - selection-free normalisation
- `server/Models/Api/CardCatalogRequests.cs` - response record and effect response field
- `server/Api/Services/Card/CardMappingService.cs`, `server/Api/Services/Deck/DeckService.cs` - response mapping
- `server/Api/Validation/GameRequestValidators.cs` - new rules, lock payload exclusion
- `client/src/services/api/types/cardCatalog.ts`, `client/src/types/cardCatalog.ts` - request and response types
- `client/src/views/admin/utils/cardAdminDetailDefaultBuilders.ts` - default row and default list
- `client/src/views/admin/components/detailPanels/stateActions/CardAdminSummonCardReadinessPanel.tsx` - new panel
- `client/src/views/admin/components/detailPanels/index.ts`, `cardAdminDetailTypes.ts` - export and props
- `client/src/views/admin/components/detailSections/CardAdminEffectsSection.tsx` - render and clear on type switch
- `client/src/views/admin/constants/runtimeModificationOptions.ts` - option + label map
- `client/src/views/admin/model/cardAdminEffectTransfer.ts` - import shape guard
- `client/src/i18n/en.json` - panel and option copy
- `e2e/helpers/multiplayer/fixtures.ts` - fixture field
- server tests and the admin e2e spec listed below

## Verification

- Server tests:
  - `AlterResourcesEffectTests`: readiness-only payload passes `CanExecute`; `Execute` readies the acting
    player (Self), the opponent (Opponent) and both (Any); readying an already-ready summon card succeeds;
    a readiness row next to a chakra adjustment applies both.
  - New engine test near `InMemoryGameInstanceRegistryOnSummonTests`: after a normal summon the summon card is
    rested and the next summon is refused with "Your summon card is rested."; an Alter Resources readiness
    effect then sets `IsSummonCardReady` true and the hand summon action is enabled again.
  - `UpdateCardEffectsRequestValidatorWildcardTypeTests`: readiness rejected on a non-AlterResources runtime
    effect, bad target range, bad operation, duplicate rows, and readiness on a `LockChakraRecovery` node.
  - `SupportActivationNormalizerTests`: a self-scoped readiness-only support node marked Selected Targets with
    no target rules is normalised selection-free.
  - `SeedManifestAuthoringTests` still passes: the new list defaults to empty, so `seed-profiles.json` needs no
    regeneration.
- Client: `npm run typecheck` and `npm run lint` clean.
- E2E: extend `e2e/admin.card-editor.spec.ts` (or add a small spec next to it): open the seeded card, set an
  effect's runtime type to Alter Resources, add a Summon Card Readiness row, assert the row renders and the
  unsaved pill appears, then Reset. The transfer specs keep passing because the new list is in the import
  shape guard.
