namespace ProjectHiddenVillage.Server;

/// <summary>
/// When the player picks an effect's targets. <see cref="Upfront"/> is the default: the selection is sent
/// together with the activation. <see cref="Prompted"/> defers the choice to execution time, so an earlier
/// step of the same chain (for example "draw 1 card") can change the candidate pool first - the engine then
/// asks with a <see cref="GamePromptType.Effect"/> prompt and resumes the chain with the answer.
/// </summary>
public enum EffectSelectionTiming
{
    Upfront,
    Prompted,
}

/// <summary>
/// Presentation bucket for a <see cref="EffectSelectionTiming.Prompted"/> selection. The server publishes
/// only this stable value; the client maps it to the prompt's title/subtitle, so wording changes never need
/// a server change.
/// </summary>
public enum EffectSelectionPromptKind
{
    Generic,
    PlaceOnDeckTop,
    PlaceOnDeckBottom,
    DiscardFromHand,
    ReturnToHand,
    SearchDeck,

    /// <summary>
    /// "Summon 1 [named] Character from your trash": the pool is not one of the player's visible zones, so the
    /// candidates only exist once the chain reaches the step (an earlier step may have put them there). The zone
    /// itself travels in <see cref="GamePrompt.CandidateZone"/>, so the same bucket also covers a deck/exile
    /// summon.
    /// </summary>
    SummonFromZone,

    /// <summary>
    /// "Destroy 1 Character": same prompted-selection shape as <see cref="SummonFromZone"/>, but the picked
    /// card is the one the destroy effect removes. The zone travels in <see cref="GamePrompt.CandidateZone"/>,
    /// so a field pick (which the board answers with the card's own Select button) and a zone pick (the
    /// card-list overlay) share this bucket.
    /// </summary>
    DestroyFromZone,

    /// <summary>
    /// "Freeze 1 Leader or Character" (N-013): the picked card gains the "Cannot Attack" keyword. Same
    /// prompted-selection shape as <see cref="DestroyFromZone"/>; the node's rules can collect candidates out
    /// of two zones at once, so <see cref="GamePrompt.CandidateZone"/> is only the first candidate's hint and
    /// the board answers the pick (the leader card and every battlefield card offer the same Select button).
    /// </summary>
    FreezeFromZone,

    /// <summary>
    /// Not a selection: a <see cref="RevealTimingMode.RevealFirst"/> step turned a card face up that the acting
    /// player could not see before (the top card of a deck, an opponent's hand / face-down support card), and the
    /// chain waits for them to acknowledge the presentation before it carries on. The prompt's single option is
    /// the acknowledgement, so the client never renders a picker for it.
    /// </summary>
    RevealPresentation,
}

public class CanExecuteResult
{
    public bool CanExecute { get; set; } = false;
    public List<string> FailedConditions { get; set; } = [];
    public List<ValidTargetResult> ValidTargets { get; set; } = [];
}

public class ValidTargetResult
{
    public string CardName { get; set; } = string.Empty;
    public PlayerZone CardZone { get; set; }
    public string CardInstanceId { get; set; } = string.Empty;
    public string SlotId { get; set; } = string.Empty;
    public string ExecuteMessage { get; set; } = string.Empty;
}


public sealed class PassiveReevaluationSpec
{
    public IReadOnlyList<PassiveTriggerKind> TriggerKinds { get; set; } = [PassiveTriggerKind.Any];

    public PassiveReevaluationScope Scope { get; set; } = PassiveReevaluationScope.SourceCardOnly;
}

public sealed class PassiveConsequenceSpec
{
    public string ConsequenceEffectTypeKey { get; set; } = string.Empty;

    public PassiveConsequenceTargetPolicy TargetPolicy { get; set; } = PassiveConsequenceTargetPolicy.SourceCard;

    public IReadOnlyDictionary<string, string>? ConsequenceArguments { get; set; }
        = new Dictionary<string, string>(StringComparer.Ordinal);
}

public sealed class KeywordModificationSpec
{
    public KeywordModificationTargetType TargetType { get; set; } = KeywordModificationTargetType.SourceCard;

    public KeywordModificationOperation Operation { get; set; } = KeywordModificationOperation.Add;

    public string Keyword { get; set; } = string.Empty;
}

public sealed class AttributeModificationSpec
{
    public AttributeModificationTargetType TargetType { get; set; } = AttributeModificationTargetType.SelectedTargets;

    public EffectTargetRange TargetRange { get; set; } = EffectTargetRange.Self;

    public EffectAttributeType Attribute { get; set; } = EffectAttributeType.CardPower;

    public AttributeModificationOperation Operation { get; set; } = AttributeModificationOperation.Add;

    public int Value { get; set; }

    public int? MinimumValue { get; set; }

    public int? MaximumValue { get; set; }
}

public sealed class ChakraAdjustmentSpec
{
    public EffectTargetRange TargetRange { get; set; } = EffectTargetRange.Self;

    public ChakraAdjustmentOperation Operation { get; set; } = ChakraAdjustmentOperation.Pay;

    public int Amount { get; set; }
}

public sealed class SummonCardFlipSpec
{
    public FaceStateTargetCategory TargetCategory { get; set; } = FaceStateTargetCategory.ChakraCard;

    public EffectTargetRange TargetRange { get; set; } = EffectTargetRange.Self;

    public SummonCardFaceState FaceState { get; set; } = SummonCardFaceState.FaceUp;
}

/// <summary>
/// Readies (restands) the target players' summon card, which is otherwise only readied by the Refresh phase.
/// The audience is player-scoped by <see cref="TargetRange"/>, the same way chakra adjustments pick theirs.
/// </summary>
public sealed class SummonCardReadinessSpec
{
    public EffectTargetRange TargetRange { get; set; } = EffectTargetRange.Self;

    public SummonCardReadinessOperation Operation { get; set; } = SummonCardReadinessOperation.Ready;
}

public sealed class FaceStateLockSpec
{
    public FaceStateTargetCategory TargetCategory { get; set; } = FaceStateTargetCategory.ChakraCard;

    public FaceStateLockOperation Operation { get; set; } = FaceStateLockOperation.CannotTurnFaceUp;

    public EffectTargetRange TargetRange { get; set; } = EffectTargetRange.Self;
}

public enum MoveCardOperationType
{
    Move,
    Draw,
}

public enum MoveCardDeckPlacementType
{
    Top,
    Bottom,
    Index,
}

public enum MoveCardMultiCardOrderingType
{
    SelectedOrder,
    Random,
}

public sealed class MoveCardActionSpec
{
    public MoveCardOperationType Operation { get; set; } = MoveCardOperationType.Move;

    public PlayerZone? SourceZone { get; set; }

    public PlayerZone? DestinationZone { get; set; }

    public int? DrawCount { get; set; }

    public int? MoveCount { get; set; }

    public int? DestinationIndex { get; set; }

    public MoveCardDeckPlacementType? DeckPlacement { get; set; }

    public MoveCardMultiCardOrderingType? MultiCardOrdering { get; set; }

    public bool AllowCrossPlayer { get; set; } = false;

    public EffectTargetRange DestinationPlayerRange { get; set; } = EffectTargetRange.Self;
}

public sealed class EffectExecutionConditionSpec
{
    public EffectExecutionConditionArgumentKey ArgumentKey { get; set; } = EffectExecutionConditionArgumentKey.SelectedOption;

    public string ExpectedValue { get; set; } = string.Empty;

    public bool IgnoreCase { get; set; } = true;

    public bool Negate { get; set; } = false;
}

public enum EffectExecutionConditionArgumentKey
{
    IsSecondTurnOrLater,
    SelectedOption,
    SummonTargetId,
    MoveCardMode,
    MoveCardDrawCount,
    MoveCardMoveCount,
    MoveCardSourceZone,
    MoveCardDestinationZone,
    MoveCardDestinationIndex,
    MoveCardDeckPlacement,
    MoveCardMultiCardOrdering,
    MoveCardDestinationPlayerId,
    MoveCardAllowCrossPlayer,
}

public static class EffectExecutionConditionArgumentKeyExtensions
{
    public static string ToWireValue(this EffectExecutionConditionArgumentKey argumentKey)
    {
        return argumentKey switch
        {
            EffectExecutionConditionArgumentKey.IsSecondTurnOrLater => "isSecondTurnOrLater",
            EffectExecutionConditionArgumentKey.SelectedOption => "selectedOption",
            EffectExecutionConditionArgumentKey.SummonTargetId => "summonTargetId",
            EffectExecutionConditionArgumentKey.MoveCardMode => "moveCardMode",
            EffectExecutionConditionArgumentKey.MoveCardDrawCount => "moveCardDrawCount",
            EffectExecutionConditionArgumentKey.MoveCardMoveCount => "moveCardMoveCount",
            EffectExecutionConditionArgumentKey.MoveCardSourceZone => "moveCardSourceZone",
            EffectExecutionConditionArgumentKey.MoveCardDestinationZone => "moveCardDestinationZone",
            EffectExecutionConditionArgumentKey.MoveCardDestinationIndex => "moveCardDestinationIndex",
            EffectExecutionConditionArgumentKey.MoveCardDeckPlacement => "moveCardDeckPlacement",
            EffectExecutionConditionArgumentKey.MoveCardMultiCardOrdering => "moveCardMultiCardOrdering",
            EffectExecutionConditionArgumentKey.MoveCardDestinationPlayerId => "moveCardDestinationPlayerId",
            EffectExecutionConditionArgumentKey.MoveCardAllowCrossPlayer => "moveCardAllowCrossPlayer",
            _ => throw new ArgumentOutOfRangeException(nameof(argumentKey), argumentKey, "Unsupported execution condition argument key."),
        };
    }
}

public sealed class EffectSpec
{
    /// <summary>
    /// Shallow copy, used when a game-local definition must change how an effect executes (support
    /// activation normalisation) without touching the shared catalogue instance. Reference-typed
    /// members are shared, so replace a member you need to alter instead of mutating it.
    /// </summary>
    public EffectSpec Clone() => (EffectSpec)MemberwiseClone();

    public string Id { get; set; } = string.Empty;

    public bool IsSubordinate { get; set; } = false;

    public RuntimeEffects RuntimeEffectType { get; set; }

    public EffectKind EffectType { get; set; } = EffectKind.Unknown;

    public EffectTiming Timing { get; set; } = EffectTiming.Unspecified;

    public EffectDurationMode DurationMode { get; set; } = EffectDurationMode.Instant;

    public EffectTargetRange TargetRange { get; set; } = EffectTargetRange.Opponent;

    public bool IsOptional { get; set; } = false;

     public int? ChakraCost { get; set; }

    public int? EffectValue { get; set; }

    public EffectRestrictions GlobalRestrictions { get; set; } = EffectRestrictions.None;

    public PassiveMode PassiveMode { get; set; } = PassiveMode.None;

    public EffectExecutionTargetSource ExecutionTargetSource { get; set; } = EffectExecutionTargetSource.SelectedTargets;

    /// <summary>
    /// Publishes the targets this step resolved under a card-local name, so a later step of the same chain can
    /// address them by name instead of by position: "Choose 1 Leader or Character" publishes <c>chosen</c>, and
    /// the freeze step at the end of the chain reads <c>chosen</c> however many steps sit in between. A producer
    /// feeds any number of consumers; the name has to be unique on the card, and it can only be read by steps the
    /// producer actually reaches through its branches (the authoring contract enforces both).
    /// </summary>
    public string? TargetSlotName { get; set; }

    /// <summary>
    /// Which published slot a <see cref="EffectExecutionTargetSource.ChainTargets"/> step executes against.
    /// Empty keeps the original meaning: the selection the chain was started with (an activation's choice, or the
    /// answer to a prompted step the chain resumes at). Named slots allow a step to act on what an earlier step
    /// resolved instead - the selection itself, a reveal, or anything else - which is how a chain can choose a
    /// card, reveal the deck top, and only resolve the chosen card when the reveal matched.
    /// </summary>
    public string? ChainTargetSlotName { get; set; }

    public EffectExecutionFlowMode ExecutionFlowMode { get; set; } = EffectExecutionFlowMode.PerStep;

    /// <summary>
    /// <see cref="EffectSelectionTiming.Upfront"/> (default) resolves targets before the effect runs;
    /// <see cref="EffectSelectionTiming.Prompted"/> asks the player with a prompt once this node executes,
    /// which is what lets an earlier chain step change the candidate pool first.
    /// </summary>
    public EffectSelectionTiming SelectionTiming { get; set; } = EffectSelectionTiming.Upfront;

    /// <summary>Copy bucket for a prompted selection; the client owns the actual wording.</summary>
    public EffectSelectionPromptKind SelectionPromptKind { get; set; } = EffectSelectionPromptKind.Generic;

    /// <summary>Search Card: reveal the chosen card(s) while they leave the searched zone.</summary>
    public bool SearchRevealSelection { get; set; } = true;

    /// <summary>Search Card: shuffle the searched deck once the chosen card(s) have left it.</summary>
    public bool SearchShuffleAfter { get; set; } = true;

    public EffectExecutionConditionSpec? ExecutionCondition { get; set; }

    public RevealTimingMode RevealTimingMode { get; set; } = RevealTimingMode.RevealLast;

    public ZoneCardRestrictionRuleSet? RevealPostConditionRuleSet { get; set; }

    public ZoneCardRestriction? RevealPostConditionRestriction { get; set; }

    public ZoneCardPropertyPredicate? RevealPostConditionPredicate { get; set; }

    public string? OnSuccessEffectId { get; set; }

    public string? OnFailureEffectId { get; set; }

    public PassiveReevaluationSpec? PassiveReevaluation { get; set; }

    public IReadOnlyList<PassiveConsequenceSpec> PassiveConsequences { get; set; } = [];

    public IReadOnlyList<AttributeModificationSpec> AttributeModifications { get; set; } = [];

    public IReadOnlyList<ChakraAdjustmentSpec> ChakraAdjustments { get; set; } = [];

    public IReadOnlyList<SummonCardFlipSpec> SummonCardFlips { get; set; } = [];

    public IReadOnlyList<SummonCardReadinessSpec> SummonCardReadiness { get; set; } = [];

    public IReadOnlyList<FaceStateLockSpec> FaceStateLocks { get; set; } = [];

    public IReadOnlyList<MoveCardActionSpec> MoveCardActions { get; set; } = [];

    public bool SuppressSummonedTargetsEffectsWhileOnField { get; set; }

    public IReadOnlyList<KeywordModificationSpec> KeywordModifications { get; set; } = [];

    public IReadOnlyList<EffectContextRuleSet> ContextRules { get; set; } = [];

    public EffectTargetRuleSet TargetRules { get; set; } = new();
}

public enum RevealTimingMode
{
    RevealFirst,
    RevealLast,
}