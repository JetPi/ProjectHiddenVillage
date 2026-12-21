namespace ProjectHiddenVillage.Server;

/// <summary>
/// What the catalogue *listing* needs and nothing more. The admin rail renders a tile from exactly these fields,
/// and the editor fetches the whole card by id when one is selected - which is what keeps a page of the catalogue
/// from deserialising every effect spec it lists.
/// </summary>
public sealed record CardCatalogListItemResponse(
    string Id,
    string DisplayName,
    string Type,
    string Color,
    string Image,
    long ImageVersion);

public sealed record CardCatalogItemResponse(
    string Id,
    string Image,
    IReadOnlyList<string> Name,
    string DisplayName,
    string Type,
    IReadOnlyList<string> Traits,
    string Color,
    string Description,
    int Damage,
    int Power,
    IReadOnlyList<string> Conditions,
    IReadOnlyList<CardCatalogEffectResponse> Effects,
    int? Life,
    int? Health,
    bool CannotBeNormalSummoned,
    string? SupportName,
    string? SupportEffect,
    int? SupportCost,
    long? ImageVersion = null);

public sealed record CardCatalogEffectResponse(
    string Id,
    bool IsSubordinate,
    string? OnSuccessEffectId,
    string? OnFailureEffectId,
    string RuntimeEffectType,
    string EffectType,
    string Timing,
    string DurationMode,
    string PassiveMode,
    CardCatalogPassiveReevaluationResponse? PassiveReevaluation,
    IReadOnlyList<CardCatalogPassiveConsequenceResponse> PassiveConsequences,
    IReadOnlyList<CardCatalogKeywordModificationResponse> KeywordModifications,
    string TargetRange,
    bool IsOptional,
    int? ChakraCost,
    string GlobalRestrictions,
    string ExecutionTargetSource,
    string ExecutionFlowMode,
    bool SuppressSummonedTargetsEffectsWhileOnField,
    string RevealTimingMode,
    CardCatalogZoneCardRestrictionRuleSetResponse? RevealPostConditionRuleSet,
    CardCatalogZoneCardRestrictionResponse? RevealPostConditionRestriction,
    CardCatalogZoneCardPropertyPredicateResponse? RevealPostConditionPredicate,
    CardCatalogEffectExecutionConditionResponse? ExecutionCondition,
    IReadOnlyList<CardCatalogAttributeModificationResponse> AttributeModifications,
    IReadOnlyList<CardCatalogChakraAdjustmentResponse> ChakraAdjustments,
    IReadOnlyList<CardCatalogSummonCardFlipResponse> SummonCardFlips,
    IReadOnlyList<CardCatalogSummonCardReadinessResponse> SummonCardReadiness,
    IReadOnlyList<CardCatalogFaceStateLockResponse> FaceStateLocks,
    IReadOnlyList<CardCatalogMoveCardActionResponse> MoveCardActions,
    IReadOnlyList<CardCatalogEffectContextRuleSetResponse> ContextRules,
    CardCatalogEffectTargetRuleSetResponse TargetRules,
    // "When does the player pick the targets": Upfront (with the activation) or Prompted (a mid-resolution
    // prompt, so an earlier chain step can change the candidate pool first).
    string? SelectionTiming = null,
    string? SelectionPromptKind = null,
    bool SearchRevealSelection = true,
    bool SearchShuffleAfter = true,
    // Chain target slots: a step publishes the targets it resolved under TargetSlotName, and a Chain Targets step
    // names the slot it reads in ChainTargetSlotName (empty = the selection the chain was started with).
    string? TargetSlotName = null,
    string? ChainTargetSlotName = null);

public sealed record CardCatalogPassiveReevaluationResponse(
    IReadOnlyList<string> TriggerKinds,
    string Scope);

public sealed record CardCatalogPassiveConsequenceResponse(
    string ConsequenceEffectTypeKey,
    string TargetPolicy,
    IReadOnlyDictionary<string, string> ConsequenceArguments);

public sealed record CardCatalogKeywordModificationResponse(
    string TargetType,
    string Operation,
    string Keyword);

public sealed record CardCatalogEffectExecutionConditionResponse(
    string ArgumentKey,
    string ExpectedValue,
    bool IgnoreCase,
    bool Negate);

public sealed record CardCatalogAttributeModificationResponse(
    string TargetType,
    string TargetRange,
    string Attribute,
    string Operation,
    int Value,
    int? MinimumValue,
    int? MaximumValue);

public sealed record CardCatalogChakraAdjustmentResponse(
    string TargetRange,
    string Operation,
    int Amount);

public sealed record CardCatalogSummonCardFlipResponse(
    string TargetCategory,
    string TargetRange,
    string FaceState);

public sealed record CardCatalogSummonCardReadinessResponse(
    string TargetRange,
    string Operation);

public sealed record CardCatalogFaceStateLockResponse(
    string TargetCategory,
    string Operation,
    string TargetRange);

public sealed record CardCatalogMoveCardActionResponse(
    string Operation,
    string? SourceZone,
    string? DestinationZone,
    int? DrawCount,
    int? MoveCount,
    int? DestinationIndex,
    string? DeckPlacement,
    string? MultiCardOrdering,
    bool AllowCrossPlayer,
    string DestinationPlayerRange);

public sealed record CardCatalogEffectContextRuleSetResponse(
    CardCatalogEffectContextConditionResponse? Player,
    CardCatalogEffectContextConditionResponse? Opponent);

public sealed record CardCatalogEffectContextConditionResponse(
    string? InZone,
    CardCatalogZoneRequirementSetResponse? InZoneRequirements);

public sealed record CardCatalogZoneRequirementSetResponse(
    IReadOnlyList<CardCatalogZoneAmountRequirementResponse> Requirements,
    string Operator,
    bool DistinctCardsAcrossRequirements);

public sealed record CardCatalogZoneAmountRequirementResponse(
    int Amount,
    string Comparison,
    CardCatalogZoneCardRestrictionResponse Restriction);

public sealed record CardCatalogEffectTargetRuleSetResponse(
    string Operator,
    int? ExactTargetCount,
    int? MinimumTargetCount,
    int? MaximumTargetCount,
    bool AutoSelectAllValidTargets,
    CardCatalogTributeTargetCompositionResponse? TributeComposition,
    IReadOnlyList<CardCatalogEffectTargetRuleResponse> Rules);

public sealed record CardCatalogEffectTargetRuleResponse(
    string Scope,
    string InZone,
    CardCatalogEffectTargetLocationSelectorResponse LocationSelector,
    string? TributeRole,
    int? ExactSelectedTargetCount,
    int? MinimumSelectedTargetCount,
    int? MaximumSelectedTargetCount,
    CardCatalogZoneCardRestrictionResponse Restriction);

public sealed record CardCatalogEffectTargetLocationSelectorResponse(
    string Kind,
    int? SupportSlotIndex);

public sealed record CardCatalogZoneCardRestrictionResponse(
    IReadOnlyList<CardCatalogZoneCardPropertyPredicateResponse> Predicates,
    string MatchMode);

public sealed record CardCatalogZoneCardRestrictionRuleSetResponse(
    IReadOnlyList<CardCatalogZoneCardRestrictionResponse> Restrictions,
    string Operator);

public sealed record CardCatalogZoneCardPropertyPredicateResponse(
    string Property,
    string Operator,
    string? Value,
    IReadOnlyList<string> Values,
    bool IgnoreCase);

public sealed record CardCatalogTributeTargetCompositionResponse(
    int? ExactTributeCount,
    int? MinimumTributeCount,
    int? MaximumTributeCount,
    bool RequireSingleSummonTarget,
    bool RequireDistinctSummonAndTributes);

public sealed record UpdateCardEffectsRequest(
    IReadOnlyList<string>? Conditions,
    IReadOnlyList<EffectSpec>? Effects,
    string? Description,
    string? SupportEffect,
    bool? CannotBeNormalSummoned = null,
    string? Type = null,
    string? Color = null,
    int? Power = null,
    int? Damage = null,
    int? Life = null,
    int? Health = null);

/// <summary>
/// Replaces a card's art after the fact. An empty value clears it.
/// </summary>
public sealed record UpdateCardImageRequest(string? Image);

/// <summary>
/// What deleting a card touches: the decks that list it (<c>deck_cards</c> has a restricting FK, so those rows
/// have to go) and the saved decks that name its id (a plain column, so they would otherwise dangle).
/// </summary>
public sealed record CardDeletionImpactResponse(
    string CardId,
    int DeckCount,
    int SavedDeckCount);

/// <summary>
/// A brand new card. The authoring fields are deliberately the same shape as
/// <see cref="UpdateCardEffectsRequest"/> so the create screen can reuse the effects editor wholesale; the
/// identity fields are the ones the update flow never edits.
/// </summary>
public sealed record CreateCardRequest(
    string CardId,
    string DisplayName,
    string? Image = null,
    IReadOnlyList<string>? Name = null,
    IReadOnlyList<string>? Traits = null,
    string? Type = null,
    string? Color = null,
    string? Description = null,
    string? SupportEffect = null,
    string? SupportName = null,
    bool? CannotBeNormalSummoned = null,
    IReadOnlyList<string>? Conditions = null,
    IReadOnlyList<EffectSpec>? Effects = null,
    int? Power = null,
    int? Damage = null,
    int? Life = null,
    int? Health = null);
