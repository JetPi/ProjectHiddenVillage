using FluentValidation;
using ProjectHiddenVillage.Server.Data.DTOs;
using System.Collections.Generic;

namespace ProjectHiddenVillage.Server;

public sealed class CreateGameForUserRequestValidator : AbstractValidator<CreateGameForUserRequest>
{
    public CreateGameForUserRequestValidator()
    {
        RuleFor(request => request.UserId)
            .NotEmpty().WithMessage("UserId is required.");

        RuleFor(request => request.DeckId)
            .NotEmpty().WithMessage("DeckId is required.");
    }
}

public sealed class JoinGameAsPlayerValidator : AbstractValidator<JoinGameAsPlayer>
{
    public JoinGameAsPlayerValidator()
    {
        RuleFor(request => request.UserId)
            .NotEmpty().WithMessage("UserId is required.");
    }
}

public sealed class ResolvePromptRequestValidator : AbstractValidator<ResolvePromptRequest>
{
    public ResolvePromptRequestValidator()
    {
        RuleFor(request => request.RequestedPlayerId)
            .NotEmpty().WithMessage("RequestedPlayerId is required.");

        RuleFor(request => request.SelectedOption)
            .NotEmpty().WithMessage("SelectedOption is required.");
    }
}

public sealed class PlayerPhaseActionRequestValidator : AbstractValidator<PlayerPhaseActionRequest>
{
    public PlayerPhaseActionRequestValidator()
    {
        RuleFor(request => request.PlayerId)
            .NotEmpty().WithMessage("PlayerId is required.");
    }
}

public sealed class GameCardActionExecutionRequestValidator : AbstractValidator<GameCardActionExecutionRequest>
{
    public GameCardActionExecutionRequestValidator()
    {
        RuleFor(request => request.PlayerId)
            .NotEmpty().WithMessage("PlayerId is required.");

        RuleFor(request => request.ActionId)
            .NotEmpty().WithMessage("ActionId is required.");

        RuleFor(request => request.SourceCardInstanceId)
            .NotEmpty().WithMessage("SourceCardInstanceId is required.");

        RuleFor(request => request.Arguments)
            .Must(arguments => arguments is not null
                && arguments.TryGetValue("supportSlotIndex", out var rawSlotIndex)
                && !string.IsNullOrWhiteSpace(rawSlotIndex)
                && int.TryParse(rawSlotIndex, out var parsedSlotIndex)
                && parsedSlotIndex >= 0
                && parsedSlotIndex < 5)
            .When(request => request.ActionId.StartsWith("set-support:", StringComparison.Ordinal)
                // The slot argument is optional: without it the engine places the card in the leftmost empty
                // support slot, which is what the client relies on. A provided slot still has to be valid.
                && request.Arguments is not null
                && request.Arguments.ContainsKey("supportSlotIndex"))
            .WithMessage("Set support actions require a valid supportSlotIndex argument between 0 and 4.");

        RuleFor(request => request.SelectedTargets)
            .Must(selectedTargets => selectedTargets is { Count: > 0 })
            .When(request => request.ActionId.StartsWith("battle-action:", StringComparison.Ordinal))
            .WithMessage("Battle actions require selecting an explicit attack target before execution.");
    }
}

public sealed class PlayerValidator : AbstractValidator<Player>
{
    public PlayerValidator()
    {
        RuleFor(player => player.Id)
            .NotEmpty().WithMessage("Player id is required.");

        RuleFor(player => player.DisplayName)
            .NotEmpty().WithMessage("Player display name is required.");

        RuleFor(player => player.Deck)
            .NotNull().WithMessage("Player deck is required.")
            .NotEmpty().WithMessage("Player deck must contain at least one card.");

        RuleForEach(player => player.Deck)
            .NotEmpty().WithMessage("Deck card ids cannot be empty.");
    }
}

public sealed class CardValidator : AbstractValidator<Card>
{
    public CardValidator()
    {
        RuleFor(card => card.Id)
            .NotEmpty().WithMessage("Card id is required.");

        RuleFor(card => card.DisplayName)
            .NotEmpty().WithMessage("Card display name is required.");

        RuleFor(card => card.Name)
            .NotNull().WithMessage("Card name entries are required.")
            .NotEmpty().WithMessage("Card must have at least one name entry.");

        RuleForEach(card => card.Name)
            .NotEmpty().WithMessage("Card name entries cannot be empty.");

        RuleFor(card => card.Conditions)
            .NotNull().WithMessage("Card conditions collection is required.");

        RuleFor(card => card.Effects)
            .NotNull().WithMessage("Card effects collection is required.");
    }
}

public sealed class UserDtoValidator : AbstractValidator<UserDto>
{
    public UserDtoValidator()
    {
        RuleFor(userDto => userDto.Username)
            .NotEmpty().WithMessage("Username is required.");

        RuleFor(userDto => userDto.Email)
            .NotEmpty().WithMessage("Email is required.")
            .EmailAddress().WithMessage("Email must be a valid email address.");

        // Same policy as recovery: registration is where the account's first password comes from, so the two
        // cannot disagree without one of them being wrong.
        RuleFor(userDto => userDto.Password)
            .ApplyUserPasswordPolicy();
    }
}

public sealed class CreateDeckRequestValidator : AbstractValidator<CreateDeckRequest>
{
    public CreateDeckRequestValidator()
    {
        RuleFor(request => request.Type)
            .IsInEnum().WithMessage("Deck type is invalid.");

        RuleFor(request => request.Cards)
            .NotEmpty().WithMessage("Cards payload is required.");

        RuleFor(request => request.UserId)
            .NotNull()
            .When(request => request.Type == Data.Entities.DeckType.User)
            .WithMessage("UserId is required when deck type is User.");
    }
}

public sealed class UserLoginDtoValidator : AbstractValidator<UserLoginDto>
{
    public UserLoginDtoValidator()
    {
        RuleFor(userDto => userDto.Email)
            .NotEmpty().WithMessage("Email is required.")
            .EmailAddress().WithMessage("Email must be a valid email address.");

        // Deliberately only non-empty: the policy applies when a password is *chosen*, not when an existing one is
        // presented. Applying the length rule here would lock out every account whose password predates it.
        RuleFor(userDto => userDto.Password)
            .NotEmpty().WithMessage("Password is required.");
    }
}

public sealed class PasswordResetRequestDtoValidator : AbstractValidator<PasswordResetRequestDto>
{
    public PasswordResetRequestDtoValidator()
    {
        RuleFor(request => request.Email)
            .NotEmpty().WithMessage("Email is required.")
            .EmailAddress().WithMessage("Email must be a valid email address.");
    }
}

public sealed class PasswordResetConfirmDtoValidator : AbstractValidator<PasswordResetConfirmDto>
{
    public PasswordResetConfirmDtoValidator()
    {
        RuleFor(request => request.Token)
            .NotEmpty().WithMessage("Token is required.");

        RuleFor(request => request.NewPassword)
            .ApplyUserPasswordPolicy();
    }
}

public sealed class UpdateCardEffectsRequestValidator : AbstractValidator<UpdateCardEffectsRequest>
{
    private static readonly HashSet<string> AllowedKeywordModificationKeywords = new(
        EffectConditionKeywords.All,
        StringComparer.OrdinalIgnoreCase);

    private static readonly string AllowedExecutionConditionArgumentKeys = string.Join(
        ", ",
        Enum.GetValues<EffectExecutionConditionArgumentKey>()
            .Select(argumentKey => argumentKey.ToWireValue()));

    private const int MaxTargetSlotNameLength = 64;

    public UpdateCardEffectsRequestValidator()
    {
        RuleFor(request => request)
            .Must(HasAnyPatchableField)
            .WithMessage("At least one patchable field is required.");

        RuleFor(request => request.Conditions)
            .Must(conditions => conditions is null || conditions.Count > 0)
            .WithMessage("Conditions must include at least one entry when provided.");

        RuleFor(request => request.Type)
            .Must(type => type is null || TryParseCardType(type, out _))
            .WithMessage("Type must be one of Leader, Character, EX Character, Chakra, or Summon.");

        RuleFor(request => request.Color)
            .Must(color => color is null || TryParseCardColor(color, out _))
            .WithMessage("Color must be one of Red, Blue, Green, or N/A.");

        RuleFor(request => request.Power)
            .GreaterThanOrEqualTo(0)
            .When(request => request.Power.HasValue)
            .WithMessage("Power cannot be negative.");

        RuleFor(request => request.Damage)
            .GreaterThanOrEqualTo(0)
            .When(request => request.Damage.HasValue)
            .WithMessage("Damage cannot be negative.");

        RuleFor(request => request.Life)
            .GreaterThanOrEqualTo(0)
            .When(request => request.Life.HasValue)
            .WithMessage("Life cannot be negative.");

        RuleFor(request => request.Health)
            .GreaterThanOrEqualTo(0)
            .When(request => request.Health.HasValue)
            .WithMessage("Health cannot be negative.");

        RuleFor(request => request)
            .Must(request => !(request.Life.HasValue && request.Health.HasValue))
            .WithMessage("Life and Health cannot both be provided in the same patch.");

        RuleFor(request => request)
            .Must(request =>
            {
                if (request.Type is null || !TryParseCardType(request.Type, out var parsedType))
                {
                    return true;
                }

                return parsedType == CardType.Leader || !request.Life.HasValue;
            })
            .WithMessage("Life can only be patched when Type is Leader.");

        RuleFor(request => request)
            .Must(request =>
            {
                if (request.Type is null || !TryParseCardType(request.Type, out var parsedType))
                {
                    return true;
                }

                return parsedType != CardType.Leader || !request.Health.HasValue;
            })
            .WithMessage("Health can only be patched for non-Leader card types.");

        RuleForEach(request => request.Conditions)
            .Must(condition => !string.IsNullOrWhiteSpace(condition))
            .WithMessage("Condition entries must be non-empty strings.")
            .Must(condition => EffectConditionKeywords.All.Contains(condition, StringComparer.OrdinalIgnoreCase))
            .WithMessage($"Condition entries must be one of: {string.Join(", ", EffectConditionKeywords.All)}.")
            .When(request => request.Conditions is not null);

        RuleForEach(request => request.Effects)
            .ChildRules(effect =>
            {
                effect.RuleFor(value => value.Id)
                    .NotEmpty().WithMessage("Effect id is required.");

                effect.RuleFor(value => value.EffectType)
                    .NotEqual(EffectKind.Unknown)
                    .WithMessage("Effect kind must be specified.");

                effect.RuleFor(value => value.Timing)
                    .NotEqual(EffectTiming.Unspecified)
                    .WithMessage("Effect timing must be specified.");

                effect.RuleFor(value => value.DurationMode)
                    .Must(durationMode => durationMode != EffectDurationMode.Continuous
                        || durationMode == EffectDurationMode.Continuous)
                    .WithMessage("Effect duration mode is invalid.");

                effect.RuleFor(value => value.ExecutionCondition)
                    .Must(condition => condition is null || Enum.IsDefined(condition.ArgumentKey))
                    .WithMessage($"Execution condition argument key must be one of: {AllowedExecutionConditionArgumentKeys}.");

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType == RuntimeEffects.RevealCard
                        || value.RevealTimingMode == RevealTimingMode.RevealLast)
                    .WithMessage("Reveal timing mode can be changed only for Reveal Card runtime effects.");

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType == RuntimeEffects.RevealCard
                        || (value.RevealPostConditionPredicate is null
                            && value.RevealPostConditionRestriction is null
                            && value.RevealPostConditionRuleSet is null))
                    .WithMessage("Reveal post-condition predicate/restriction/rule-set can only be set for Reveal Card runtime effects.");

                effect.RuleFor(value => value)
                    .Must(value => (value.RevealPostConditionPredicate is null
                            && value.RevealPostConditionRestriction is null
                            && value.RevealPostConditionRuleSet is null)
                        || value.RevealTimingMode == RevealTimingMode.RevealFirst)
                    .WithMessage("Reveal post-condition predicate/restriction/rule-set requires Reveal Timing Mode to be Reveal First.");

                effect.RuleFor(value => value)
                    .Must(value => value.RevealPostConditionRuleSet is null
                        || value.RevealPostConditionRuleSet.Restrictions is { Count: > 0 })
                    .WithMessage("Reveal post-condition rule set must include at least one restriction group.");

                // The post-condition is evaluated on the cards this step turned over, so those cards must come
                // from its own target rules. Resolving them from an earlier step's choice (Chain Targets) checked
                // the condition against the card the player picked - already a visible Leader/Character - instead
                // of the revealed one, and presented nothing.
                effect.RuleFor(value => value)
                    .Must(value => value.RevealTimingMode != RevealTimingMode.RevealFirst
                        || value.ExecutionTargetSource == EffectExecutionTargetSource.SelectedTargets)
                    .WithMessage("A Reveal First step reveals the cards its post-condition checks, so it must use Execution Target Source = Selected Targets.");

                effect.RuleFor(value => value)
                    .Must(value => value.RevealPostConditionRestriction is null
                        || value.RevealPostConditionRestriction.Predicates is { Count: > 0 })
                    .WithMessage("Reveal post-condition restriction must include at least one predicate.");

                effect.RuleForEach(value => value.RevealPostConditionRuleSet!.Restrictions)
                    .Must(restriction => restriction.Predicates is { Count: > 0 })
                    .When(value => value.RevealPostConditionRuleSet is not null)
                    .WithMessage("Reveal post-condition restriction groups must include at least one predicate.");

                effect.RuleForEach(value => value.RevealPostConditionRuleSet!.Restrictions)
                    .ChildRules(restriction =>
                    {
                        restriction.RuleForEach(value => value.Predicates)
                            .Must(HasValidPredicateValuePayload)
                            .WithMessage("Reveal post-condition predicate value payload does not match the selected operator.");
                    })
                    .When(value => value.RevealPostConditionRuleSet is not null);

                effect.RuleForEach(value => value.RevealPostConditionRestriction!.Predicates)
                    .Must(HasValidPredicateValuePayload)
                    .When(value => value.RevealPostConditionRestriction is not null)
                    .WithMessage("Reveal post-condition predicate value payload does not match the selected operator.");

                effect.RuleFor(value => value.ChakraCost)
                    .GreaterThanOrEqualTo(0)
                    .When(value => value.ChakraCost.HasValue)
                    .WithMessage("Effect chakra cost cannot be negative.");

                effect.RuleForEach(value => value.KeywordModifications)
                    .ChildRules(keywordModification =>
                    {
                        keywordModification.RuleFor(value => value.Keyword)
                            .Must(IsSupportedKeywordModificationKeyword)
                            .WithMessage("Keyword modifications must use a supported effect condition keyword.");
                    });

                effect.RuleFor(value => value.ContextRules)
                    .NotNull().WithMessage("Effect context rules are required.");

                effect.RuleFor(value => value.TargetRules)
                    .NotNull().WithMessage("Effect target rules are required.");

                effect.RuleFor(value => value)
                    .Must(UsesSupportedPredicatePropertiesOnly)
                    .WithMessage("Predicates can only use Self, Name, Trait, Type, Color, Power, Damage, Health, CurrentHealth, and IsRested properties.");

                effect.RuleFor(value => value.TargetRules.ExactTargetCount)
                    .GreaterThanOrEqualTo(0)
                    .When(value => value.TargetRules.ExactTargetCount.HasValue)
                    .WithMessage("Exact target count cannot be negative.");

                effect.RuleFor(value => value.TargetRules.MinimumTargetCount)
                    .GreaterThanOrEqualTo(0)
                    .When(value => value.TargetRules.MinimumTargetCount.HasValue)
                    .WithMessage("Minimum target count cannot be negative.");

                effect.RuleFor(value => value.TargetRules.MaximumTargetCount)
                    .GreaterThanOrEqualTo(0)
                    .When(value => value.TargetRules.MaximumTargetCount.HasValue)
                    .WithMessage("Maximum target count cannot be negative.");

                effect.RuleFor(value => value.TargetRules)
                    .Must(targetRules =>
                        !targetRules.ExactTargetCount.HasValue
                        || (!targetRules.MinimumTargetCount.HasValue && !targetRules.MaximumTargetCount.HasValue))
                    .WithMessage("Exact target count cannot be combined with minimum or maximum target count.");

                effect.RuleFor(value => value.TargetRules)
                    .Must(targetRules =>
                        !targetRules.AutoSelectAllValidTargets
                        || (!targetRules.ExactTargetCount.HasValue
                            && !targetRules.MinimumTargetCount.HasValue
                            && !targetRules.MaximumTargetCount.HasValue))
                    .WithMessage("Auto-select all valid targets cannot be combined with exact, minimum, or maximum target count.");

                effect.RuleFor(value => value.TargetRules)
                    .Must(targetRules =>
                    {
                        if (targetRules.ExactTargetCount.HasValue)
                        {
                            return true;
                        }

                        if (!targetRules.MinimumTargetCount.HasValue || !targetRules.MaximumTargetCount.HasValue)
                        {
                            return true;
                        }

                        return targetRules.MinimumTargetCount.Value <= targetRules.MaximumTargetCount.Value;
                    })
                    .WithMessage("Minimum target count cannot be greater than maximum target count.");

                effect.RuleForEach(value => value.TargetRules.Rules)
                    .ChildRules(rule =>
                    {
                        rule.RuleFor(value => value.ExactSelectedTargetCount)
                            .GreaterThanOrEqualTo(0)
                            .When(value => value.ExactSelectedTargetCount.HasValue)
                            .WithMessage("Rule exact selected target count cannot be negative.");

                        rule.RuleFor(value => value.MinimumSelectedTargetCount)
                            .GreaterThanOrEqualTo(0)
                            .When(value => value.MinimumSelectedTargetCount.HasValue)
                            .WithMessage("Rule minimum selected target count cannot be negative.");

                        rule.RuleFor(value => value.MaximumSelectedTargetCount)
                            .GreaterThanOrEqualTo(0)
                            .When(value => value.MaximumSelectedTargetCount.HasValue)
                            .WithMessage("Rule maximum selected target count cannot be negative.");

                        rule.RuleFor(value => value)
                            .Must(value => !value.ExactSelectedTargetCount.HasValue
                                || (!value.MinimumSelectedTargetCount.HasValue && !value.MaximumSelectedTargetCount.HasValue))
                            .WithMessage("Rule exact selected target count cannot be combined with minimum or maximum selected target count.");

                        rule.RuleFor(value => value)
                            .Must(value => value.TributeRole is null || value.InZone != PlayerZone.Leader)
                            .WithMessage("Leader zone cannot be used with tribute target roles.");

                        rule.RuleFor(value => value)
                            .Must(value => !UsesUnsupportedLeaderPredicate(value))
                            .WithMessage("Leader zone target rules cannot use Health or CurrentHealth predicates. Use life/damage/power leader attributes instead.");

                        rule.RuleFor(value => value)
                            .Must(HasValidLocationSelector)
                            .WithMessage("Target rule location selector is invalid for the selected zone.");

                        rule.RuleFor(value => value)
                            .Must(value =>
                            {
                                if (!value.MinimumSelectedTargetCount.HasValue || !value.MaximumSelectedTargetCount.HasValue)
                                {
                                    return true;
                                }

                                return value.MinimumSelectedTargetCount.Value <= value.MaximumSelectedTargetCount.Value;
                            })
                            .WithMessage("Rule minimum selected target count cannot be greater than maximum selected target count.");

                        rule.RuleForEach(value => value.Restriction.Predicates)
                            .ChildRules(predicate =>
                            {
                                predicate.RuleFor(value => value)
                                    .Must(HasValidPredicateValuePayload)
                                    .WithMessage("Predicate value payload does not match the selected operator.");
                            });
                    });

                effect.RuleFor(value => value.TargetRules.TributeComposition)
                    .Must(composition => composition is null ||
                        !composition.ExactTributeCount.HasValue ||
                        (!composition.MinimumTributeCount.HasValue && !composition.MaximumTributeCount.HasValue))
                    .WithMessage("Exact tribute count cannot be combined with minimum or maximum tribute count.");

                effect.RuleFor(value => value.TargetRules.TributeComposition)
                    .Must(composition => composition is null
                        || !composition.MinimumTributeCount.HasValue
                        || !composition.MaximumTributeCount.HasValue
                        || composition.MinimumTributeCount.Value <= composition.MaximumTributeCount.Value)
                    .WithMessage("Minimum tribute count cannot be greater than maximum tribute count.");

                effect.RuleFor(value => value.TargetRules.TributeComposition)
                    .Must(composition => composition is null
                        || (!composition.ExactTributeCount.HasValue || composition.ExactTributeCount.Value >= 0)
                        && (!composition.MinimumTributeCount.HasValue || composition.MinimumTributeCount.Value >= 0)
                        && (!composition.MaximumTributeCount.HasValue || composition.MaximumTributeCount.Value >= 0))
                    .WithMessage("Tribute composition counts cannot be negative.");

                effect.RuleFor(value => value.TargetRules)
                    .Must(targetRules => targetRules.TributeComposition is null
                        || targetRules.Rules.Any(rule => rule.TributeRole == TributeTargetRole.SummonCandidate))
                    .WithMessage("Tribute composition requires at least one summon candidate target rule.");

                effect.RuleFor(value => value.TargetRules)
                    .Must(targetRules => targetRules.TributeComposition is null
                        || targetRules.Rules.Any(rule => rule.TributeRole == TributeTargetRole.TributeMaterial))
                    .WithMessage("Tribute composition requires at least one tribute material target rule.");

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.Tribute
                        || value.TargetRules.TributeComposition is not null
                        || !value.TargetRules.Rules.Any(rule =>
                            rule.ExactSelectedTargetCount.HasValue
                            || rule.MinimumSelectedTargetCount.HasValue
                            || rule.MaximumSelectedTargetCount.HasValue))
                    .WithMessage("Rule selected target count constraints require tribute composition.");

                effect.RuleFor(value => value)
                    .Must(value => value.DurationMode == EffectDurationMode.Instant
                        || value.RuntimeEffectType is RuntimeEffects.ChangeValues or RuntimeEffects.GainEffect or RuntimeEffects.FreezeCard
                        || value.RuntimeEffectType == RuntimeEffects.LockChakraRecovery
                        || (value.RuntimeEffectType == RuntimeEffects.AlterResources && value.FaceStateLocks.Count > 0))
                    .WithMessage("Non-instant duration is currently supported only for Change Values, Gain Effect, Freeze Card, Lock Chakra Recovery, and Alter Resources face-state lock effects.");

                // "You cannot turn your CHAKRA face-up" restricts a *player*: the audience comes from the
                // effect's TargetRange, so the node must not ask for a selection and carries no other
                // payload (that combination is what used to make N-016 unplayable with "No valid targets").
                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.LockChakraRecovery
                        || value.ExecutionTargetSource == EffectExecutionTargetSource.None)
                    .WithMessage("Lock Chakra Recovery affects the players in Target Range, so it needs no selected targets: set Execution Target Source to None.");

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.LockChakraRecovery
                        || (value.AttributeModifications.Count == 0
                            && value.ChakraAdjustments.Count == 0
                            && value.SummonCardFlips.Count == 0
                            && value.SummonCardReadiness.Count == 0
                            && value.FaceStateLocks.Count == 0
                            && value.MoveCardActions.Count == 0
                            && value.KeywordModifications.Count == 0))
                    .WithMessage("Lock Chakra Recovery carries no other effect payload: use a separate node for each behaviour.");

                // "Interrupt that attack": the effect cancels the pending attack itself (InterruptAttackEffect),
                // so it must not ask for a selection either. The stale exactTargetCount N-008 carried on a
                // None-sourced node made the whole activation read "No valid targets available.".
                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.InterruptAttack
                        || value.ExecutionTargetSource == EffectExecutionTargetSource.None)
                    .WithMessage("Interrupt Attack resolves the pending attack itself, so it needs no selected targets: set Execution Target Source to None.");

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.InterruptAttack
                        || (value.TargetRules.Rules.Count == 0
                            && value.TargetRules.ExactTargetCount is null
                            && value.TargetRules.MinimumTargetCount is null
                            && value.TargetRules.MaximumTargetCount is null))
                    .WithMessage("Interrupt Attack collects no target selection: remove its target rules and counts.");

                effect.RuleForEach(value => value.SummonCardFlips)
                    .ChildRules(flipSpec =>
                    {
                        flipSpec.RuleFor(value => value.TargetCategory)
                            .Must(IsSupportedFaceStateTargetCategory)
                            .WithMessage("Face-state flip target category must be ChakraCard or SupportZoneCards.");

                        flipSpec.RuleFor(value => value.TargetRange)
                            .Must(range => range is EffectTargetRange.Self or EffectTargetRange.Opponent or EffectTargetRange.Any)
                            .WithMessage("Face-state flip target range must be Self, Opponent, or Any.");

                        flipSpec.RuleFor(value => value.FaceState)
                            .Must(Enum.IsDefined)
                            .WithMessage("Face-state flip face state is invalid.");
                    });

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType == RuntimeEffects.AlterResources || value.SummonCardFlips.Count == 0)
                    .WithMessage("Face-state flips can only be set for Alter Resources runtime effects.");

                effect.RuleForEach(value => value.SummonCardReadiness)
                    .ChildRules(readinessSpec =>
                    {
                        readinessSpec.RuleFor(value => value.TargetRange)
                            .Must(range => range is EffectTargetRange.Self or EffectTargetRange.Opponent or EffectTargetRange.Any)
                            .WithMessage("Summon-card readiness target range must be Self, Opponent, or Any.");

                        readinessSpec.RuleFor(value => value.Operation)
                            .Must(operation => operation == SummonCardReadinessOperation.Ready)
                            .WithMessage("Summon-card readiness operation must be Ready.");
                    });

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType == RuntimeEffects.AlterResources || value.SummonCardReadiness.Count == 0)
                    .WithMessage("Summon-card readiness can only be set for Alter Resources runtime effects.");

                effect.RuleFor(value => value.SummonCardReadiness)
                    .Must(readinessRows =>
                    {
                        var keys = new HashSet<string>(StringComparer.Ordinal);

                        foreach (var readiness in readinessRows)
                        {
                            var key = $"{readiness.TargetRange}:{readiness.Operation}";
                            if (!keys.Add(key))
                            {
                                return false;
                            }
                        }

                        return true;
                    })
                    .WithMessage("Summon-card readiness cannot contain duplicate target-range/operation combinations.");

                effect.RuleForEach(value => value.FaceStateLocks)
                    .ChildRules(lockSpec =>
                    {
                        lockSpec.RuleFor(value => value.TargetCategory)
                            .Must(IsSupportedFaceStateTargetCategory)
                            .WithMessage("Face-state lock target category must be ChakraCard or SupportZoneCards.");

                        lockSpec.RuleFor(value => value.Operation)
                            .Must(operation => operation == FaceStateLockOperation.CannotTurnFaceUp)
                            .WithMessage("Face-state lock operation must be CannotTurnFaceUp.");

                        lockSpec.RuleFor(value => value.TargetRange)
                            .Must(range => range is EffectTargetRange.Self or EffectTargetRange.Opponent or EffectTargetRange.Any)
                            .WithMessage("Face-state lock target range must be Self, Opponent, or Any.");
                    });

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType == RuntimeEffects.AlterResources || value.FaceStateLocks.Count == 0)
                    .WithMessage("Face-state locks can only be set for Alter Resources runtime effects.");

                effect.RuleFor(value => value)
                    .Must(value => value.FaceStateLocks.Count == 0 || value.DurationMode != EffectDurationMode.Instant)
                    .WithMessage("Face-state locks require a non-instant duration mode.");

                effect.RuleFor(value => value.FaceStateLocks)
                    .Must(faceStateLocks =>
                    {
                        var keys = new HashSet<string>(StringComparer.Ordinal);

                        foreach (var faceStateLock in faceStateLocks)
                        {
                            var key = $"{faceStateLock.TargetCategory}:{faceStateLock.Operation}:{faceStateLock.TargetRange}";
                            if (!keys.Add(key))
                            {
                                return false;
                            }
                        }

                        return true;
                    })
                    .WithMessage("Face-state locks cannot contain duplicate category/operation/target-range combinations.");

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.MoveCard || value.MoveCardActions.Count > 0)
                    .WithMessage("MoveCard runtime effects require at least one move-card action.");

                // A node that defers its target choice asks the player mid-resolution ("draw 1 card, then place
                // 1 card from your hand on top of your deck"). It needs something to pick from, and it cannot
                // live in an atomic chain, which pre-plans and therefore cannot suspend.
                effect.RuleFor(value => value)
                    .Must(value => value.SelectionTiming != EffectSelectionTiming.Prompted
                        || value.ExecutionTargetSource == EffectExecutionTargetSource.SelectedTargets)
                    .WithMessage("Prompted selection needs Execution Target Source = Selected Targets.");

                effect.RuleFor(value => value)
                    .Must(value => value.SelectionTiming != EffectSelectionTiming.Prompted
                        || value.ExecutionFlowMode != EffectExecutionFlowMode.AtomicChain)
                    .WithMessage("Prompted selection cannot run inside an Atomic Chain: atomic chains pre-plan and cannot suspend.");

                effect.RuleFor(value => value)
                    .Must(value => value.SelectionTiming != EffectSelectionTiming.Prompted
                        || value.TargetRules.Rules.Count > 0
                        || value.TargetRules.ExactTargetCount.HasValue
                        || value.TargetRules.MinimumTargetCount.HasValue
                        || value.TargetRules.MaximumTargetCount.HasValue
                        || value.MoveCardActions.Any(action =>
                            action.Operation == MoveCardOperationType.Move && action.SourceZone is not null))
                    .WithMessage("Prompted selection needs candidates: declare target rules/counts, or a move-card action with a source zone.");

                // "Choose 1 Leader or Character" as its own clause: it collects the choice and resolves nothing,
                // so the chosen cards have to be named by its target rules.
                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.SelectTargets
                        || value.ExecutionTargetSource == EffectExecutionTargetSource.SelectedTargets)
                    .WithMessage("Select Targets collects the player's choice, so it must use Execution Target Source = Selected Targets.");

                // The automatic triggers are dispatched with no activation payload, so an upfront selection has
                // nothing to read and the step would resolve zero targets, fail and end the chain - silently,
                // since it is a triggered effect with no action chip to explain the no-op.
                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.SelectTargets
                        || value.Timing is not (EffectTiming.OnSummon or EffectTiming.WhenAttacking)
                        || value.SelectionTiming == EffectSelectionTiming.Prompted)
                    .WithMessage("An [On Summon] / [When Attacking] step cannot receive an upfront selection: set Select Targets' Selection Timing to Prompted so the chain can ask.");

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.SelectTargets
                        || value.TargetRules.Rules.Count > 0)
                    .WithMessage("Select Targets must describe what may be chosen in Target Rules.");

                // Chain Targets executes the choice an earlier step of the same chain made, so the node has to be
                // a step of that chain and must not ask for a selection of its own.
                effect.RuleFor(value => value)
                    .Must(value => value.ExecutionTargetSource != EffectExecutionTargetSource.ChainTargets
                        || value.IsSubordinate)
                    .WithMessage("Chain Targets resolves an earlier step's choice, so the node must be a chain step: mark it subordinate and branch to it from the effect that starts the chain.");

                effect.RuleFor(value => value)
                    .Must(value => value.ExecutionTargetSource != EffectExecutionTargetSource.ChainTargets
                        || value.SelectionTiming == EffectSelectionTiming.Upfront)
                    .WithMessage("Chain Targets executes the choice an earlier step already made, so the node must not ask again: set Selection Timing to Upfront.");

                // Target slots: a step that resolves its own targets may publish them under a name, and a
                // Chain Targets step may name the slot it reads. The name is how a chain acts on "what an earlier
                // step resolved" instead of "whatever position it happens to sit at".
                effect.RuleFor(value => value)
                    .Must(value => value.TargetSlotName is null
                        || (value.TargetSlotName.Trim().Length is > 0 and <= MaxTargetSlotNameLength))
                    .WithMessage($"Publishes Target Slot must be a name of at most {MaxTargetSlotNameLength} characters.");

                effect.RuleFor(value => value)
                    .Must(value => value.ChainTargetSlotName is null
                        || (value.ChainTargetSlotName.Trim().Length is > 0 and <= MaxTargetSlotNameLength))
                    .WithMessage($"Chain Target Slot must be a name of at most {MaxTargetSlotNameLength} characters.");

                effect.RuleFor(value => value)
                    .Must(value => value.TargetSlotName is null
                        || value.ExecutionTargetSource == EffectExecutionTargetSource.SelectedTargets)
                    .WithMessage("Only a step that resolves its own targets can publish a target slot: set Execution Target Source to Selected Targets.");

                effect.RuleFor(value => value)
                    .Must(value => value.ChainTargetSlotName is null
                        || value.ExecutionTargetSource == EffectExecutionTargetSource.ChainTargets)
                    .WithMessage("Chain Target Slot is only meaningful with Execution Target Source = Chain Targets.");

                // "Search your deck for a card": the searched deck is the candidate pool, so exactly one move
                // action from the deck describes what happens to the chosen card.
                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.SearchCard
                        || value.MoveCardActions.Count(action => action.Operation == MoveCardOperationType.Move) == 1)
                    .WithMessage("Search Card requires exactly one move action.");

                effect.RuleFor(value => value)
                    .Must(value => value.RuntimeEffectType != RuntimeEffects.SearchCard
                        || value.MoveCardActions
                            .Where(action => action.Operation == MoveCardOperationType.Move)
                            .All(action => action.SourceZone == PlayerZone.Deck))
                    .WithMessage("Search Card move actions must search the deck (Source Zone = Deck).");

                effect.RuleForEach(value => value.MoveCardActions)
                    .ChildRules(action =>
                    {
                        action.RuleFor(value => value)
                            .Must(value => value.Operation != MoveCardOperationType.Draw
                                || !value.DrawCount.HasValue
                                || value.DrawCount.Value > 0)
                            .WithMessage("MoveCard draw actions must use a positive draw count when provided.");

                        action.RuleFor(value => value)
                            .Must(value => value.Operation != MoveCardOperationType.Move
                                || !value.MoveCount.HasValue
                                || value.MoveCount.Value > 0)
                            .WithMessage("MoveCard move actions must use a positive move count when provided.");

                        action.RuleFor(value => value)
                            .Must(value => value.Operation != MoveCardOperationType.Move
                                || (value.SourceZone.HasValue && value.DestinationZone.HasValue))
                            .WithMessage("MoveCard move actions require source and destination zones.");

                        action.RuleFor(value => value)
                            .Must(value => value.Operation != MoveCardOperationType.Move
                                || (!value.DestinationIndex.HasValue || value.DestinationIndex.Value >= 0))
                            .WithMessage("MoveCard destination index must be non-negative.");

                        action.RuleFor(value => value)
                            .Must(value => value.Operation != MoveCardOperationType.Move
                                || !value.DeckPlacement.HasValue
                                || Enum.IsDefined(value.DeckPlacement.Value))
                            .WithMessage("MoveCard deck placement must be Top, Bottom, or Index.");

                        action.RuleFor(value => value)
                            .Must(value => value.Operation != MoveCardOperationType.Move
                                || !value.MultiCardOrdering.HasValue
                                || Enum.IsDefined(value.MultiCardOrdering.Value))
                            .WithMessage("MoveCard multi-card ordering must be SelectedOrder or Random.");

                        action.RuleFor(value => value)
                            .Must(value => value.Operation != MoveCardOperationType.Move
                                || value.DestinationZone != PlayerZone.Deck
                                || (value.DeckPlacement ?? MoveCardDeckPlacementType.Top) != MoveCardDeckPlacementType.Index
                                || value.DestinationIndex.HasValue)
                            .WithMessage("MoveCard destination index is required when destination zone is Deck and placement is Index.");

                        action.RuleFor(value => value)
                            .Must(value => value.Operation != MoveCardOperationType.Move
                                || (IsSupportedMoveCardZone(value.SourceZone)
                                    && IsSupportedMoveCardZone(value.DestinationZone)))
                            .WithMessage("MoveCard move actions support only Hand, Deck, Trash, ExileZone, SupportZone, and CharacterField zones.");

                        action.RuleFor(value => value.DestinationPlayerRange)
                            .Must(range => range is EffectTargetRange.Self or EffectTargetRange.Opponent or EffectTargetRange.Any)
                            .WithMessage("MoveCard destination player range must be Self, Opponent, or Any.");
                    });
            })
            .When(request => request.Effects is not null);

        RuleFor(request => request.Effects)
            .Must(effects => effects is null || HasUniqueEffectIds(effects))
            .WithMessage("Effect ids must be unique.");

        RuleFor(request => request.Effects)
            .Must(effects => effects is null || HasValidBranchTargets(effects))
            .WithMessage("OnSuccessEffectId and OnFailureEffectId must reference existing effect ids and cannot self-reference.");

        RuleFor(request => request.Effects)
            .Must(effects => effects is null || !HasBranchCycle(effects))
            .WithMessage("Effect branch graph cannot contain cycles.");

        RuleFor(request => request.Effects)
            .Must(effects => effects is null || BranchTargetsMustReferenceEntryEffects(effects))
            .WithMessage("Effects referenced by OnSuccessEffectId or OnFailureEffectId must be marked as subordinate.");

        RuleFor(request => request.Effects)
            .Must(effects => effects is null || BranchTargetsShareTheirStartersTiming(effects))
            .WithMessage("An effect reached through OnSuccessEffectId or OnFailureEffectId must use the same timing as the effect that branches to it: a chain starts once and runs as one trigger, so every step shares its starter's timing.");

        RuleFor(request => request.Effects)
            .Must(effects => effects is null || TargetSlotsResolveToAnEarlierProducer(effects))
            .WithMessage("A Chain Target Slot must be unique on the card and published by a step earlier in the same chain (the publisher must reach the step that reads it).");

        RuleFor(request => request.Effects)
            .Must(effects => effects is null || RevealFirstBranchTargetsNameTheirTargets(effects))
            .WithMessage("A step reached from a Reveal First effect must name what it acts on: use Chain Targets with a slot the reveal publishes, or declare its own target rules. The executor no longer infers the revealed cards from the step's position in the chain.");
    }

    private static bool HasAnyPatchableField(UpdateCardEffectsRequest request)
    {
        return request.Conditions is not null
            || request.Effects is not null
            || request.Description is not null
            || request.SupportEffect is not null
            || request.CannotBeNormalSummoned.HasValue
            || request.Type is not null
            || request.Color is not null
            || request.Power.HasValue
            || request.Damage.HasValue
            || request.Life.HasValue
            || request.Health.HasValue;
    }

    private static bool TryParseCardType(string value, out CardType parsedType)
    {
        var normalized = NormalizeCardEnumValue(value);

        if (string.Equals(normalized, "EXCHARACTER", StringComparison.OrdinalIgnoreCase))
        {
            parsedType = CardType.ExCharacter;
            return true;
        }

        if (string.Equals(normalized, "LEADER", StringComparison.OrdinalIgnoreCase))
        {
            parsedType = CardType.Leader;
            return true;
        }

        if (string.Equals(normalized, "CHARACTER", StringComparison.OrdinalIgnoreCase))
        {
            parsedType = CardType.Character;
            return true;
        }

        if (string.Equals(normalized, "CHAKRA", StringComparison.OrdinalIgnoreCase))
        {
            parsedType = CardType.Chakra;
            return true;
        }

        if (string.Equals(normalized, "SUMMON", StringComparison.OrdinalIgnoreCase))
        {
            parsedType = CardType.Summon;
            return true;
        }

        parsedType = default;
        return false;
    }

    private static bool TryParseCardColor(string value, out CardColor parsedColor)
    {
        var normalized = NormalizeCardEnumValue(value);

        if (string.Equals(normalized, "NA", StringComparison.OrdinalIgnoreCase)
            || string.Equals(normalized, "NOTAPPLICABLE", StringComparison.OrdinalIgnoreCase))
        {
            parsedColor = CardColor.NotApplicable;
            return true;
        }

        if (Enum.TryParse<CardColor>(normalized, ignoreCase: true, out var parsed))
        {
            parsedColor = parsed;
            return true;
        }

        parsedColor = default;
        return false;
    }

    private static string NormalizeCardEnumValue(string value)
    {
        return value.Trim()
            .Replace(" ", string.Empty, StringComparison.Ordinal)
            .Replace("-", string.Empty, StringComparison.Ordinal)
            .Replace("/", string.Empty, StringComparison.Ordinal);
    }

    private static bool UsesUnsupportedLeaderPredicate(EffectTargetRule rule)
    {
        if (rule.InZone != PlayerZone.Leader)
        {
            return false;
        }

        var predicates = rule.Restriction.Predicates ?? [];
        return predicates.Any(predicate =>
            predicate.Property is ZoneCardProperty.Health or ZoneCardProperty.CurrentHealth);
    }

    private static bool IsSupportedMoveCardZone(PlayerZone? zone)
    {
        return zone is null
            or PlayerZone.Hand
            or PlayerZone.Deck
            or PlayerZone.Trash
            or PlayerZone.ExileZone
            or PlayerZone.SupportZone
            or PlayerZone.CharacterField;
    }

    private static bool IsSupportedFaceStateTargetCategory(FaceStateTargetCategory category)
    {
        return category is FaceStateTargetCategory.ChakraCard or FaceStateTargetCategory.SupportZoneCards;
    }

    private static bool IsSupportedKeywordModificationKeyword(string keyword)
    {
        if (string.IsNullOrWhiteSpace(keyword))
        {
            return false;
        }

        return AllowedKeywordModificationKeywords.Contains(keyword.Trim());
    }

    private static bool HasUniqueEffectIds(IReadOnlyList<EffectSpec> effects)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);

        foreach (var effect in effects)
        {
            var id = effect.Id?.Trim() ?? string.Empty;
            if (!seen.Add(id))
            {
                return false;
            }
        }

        return true;
    }

    private static bool HasValidBranchTargets(IReadOnlyList<EffectSpec> effects)
    {
        // Ids are trimmed defensively: a null id is the uniqueness rule's business to report, and this check must
        // not turn that report into an exception.
        var validIds = effects
            .Select(effect => effect.Id?.Trim() ?? string.Empty)
            .ToHashSet(StringComparer.Ordinal);

        foreach (var effect in effects)
        {
            var sourceId = effect.Id?.Trim() ?? string.Empty;
            var onSuccess = effect.OnSuccessEffectId?.Trim();
            var onFailure = effect.OnFailureEffectId?.Trim();

            if (!string.IsNullOrWhiteSpace(onSuccess))
            {
                if (!validIds.Contains(onSuccess) || string.Equals(sourceId, onSuccess, StringComparison.Ordinal))
                {
                    return false;
                }
            }

            if (!string.IsNullOrWhiteSpace(onFailure))
            {
                if (!validIds.Contains(onFailure) || string.Equals(sourceId, onFailure, StringComparison.Ordinal))
                {
                    return false;
                }
            }
        }

        return true;
    }

    private static bool HasBranchCycle(IReadOnlyList<EffectSpec> effects)
    {
        var branchEdgesById = new Dictionary<string, string[]>(StringComparer.Ordinal);

        foreach (var effect in effects)
        {
            // A duplicate id is the uniqueness rule's business. Building the edge map by index keeps this check
            // from throwing on the very input another rule is already rejecting.
            branchEdgesById[effect.Id?.Trim() ?? string.Empty] = new[]
            {
                effect.OnSuccessEffectId?.Trim(),
                effect.OnFailureEffectId?.Trim(),
            }
                .Where(target => !string.IsNullOrWhiteSpace(target))
                .Cast<string>()
                .ToArray();
        }

        var visited = new HashSet<string>(StringComparer.Ordinal);
        var recursionStack = new HashSet<string>(StringComparer.Ordinal);

        foreach (var nodeId in branchEdgesById.Keys)
        {
            if (DetectCycle(nodeId, branchEdgesById, visited, recursionStack))
            {
                return true;
            }
        }

        return false;
    }

    /// <summary>
    /// A chain starts once and runs as one trigger, so every effect reached through <c>OnSuccessEffectId</c> /
    /// <c>OnFailureEffectId</c> keeps the timing of the effect that branches to it. That keeps timing-based
    /// checks (trigger dispatch, ability windows) reading the whole chain under the starter's window instead of
    /// finding steps with a window of their own.
    ///
    /// Independent effects are deliberately unaffected: a card may still declare several roots that share a
    /// timing (N-016 declares two `SupportActivated` roots), because nothing branches to them.
    ///
    /// The summon procedure is the one hand-off that is not a chain: a `Tribute` / summon-requirement node
    /// resolves the summon, and the summoned card's "[On Summon]" effect starts the summon-trigger chain, which
    /// therefore has to carry the trigger timing (N-003/N-005/N-014/N-022 all branch from a `During Your Main`
    /// requirement to an `On Summon` node by design).
    /// </summary>
    private static bool BranchTargetsShareTheirStartersTiming(IReadOnlyList<EffectSpec> effects)
    {
        // Built by index for the same reason as the other branch checks: duplicate or missing ids are another
        // rule's report, and this check must not convert that report into an exception.
        var effectById = new Dictionary<string, EffectSpec>(StringComparer.Ordinal);
        foreach (var effect in effects)
        {
            effectById[effect.Id?.Trim() ?? string.Empty] = effect;
        }

        foreach (var effect in effects)
        {
            if (IsSummonProcedureHandOff(effect))
            {
                continue;
            }

            foreach (var branchTargetId in (string?[])[effect.OnSuccessEffectId?.Trim(), effect.OnFailureEffectId?.Trim()])
            {
                if (string.IsNullOrWhiteSpace(branchTargetId)
                    || !effectById.TryGetValue(branchTargetId, out var branchTarget))
                {
                    continue;
                }

                if (branchTarget.Timing != effect.Timing)
                {
                    return false;
                }
            }
        }

        return true;
    }

    /// <summary>
    /// True for the summon procedure's hand-off to the summoned card's own trigger chain, which legitimately
    /// changes timing (`During Your Main` requirement -> `On Summon` effect).
    /// </summary>
    private static bool IsSummonProcedureHandOff(EffectSpec effect)
    {
        return effect.RuntimeEffectType == RuntimeEffects.Tribute
            || effect.EffectType == EffectKind.SummonRequirement;
    }

    /// <summary>
    /// Every <see cref="EffectSpec.ChainTargetSlotName"/> has to resolve to exactly one producer that runs before
    /// it. Slot names are card-local, so a duplicate producer would make the consumer ambiguous; and requiring the
    /// producer to *reach* the consumer through branch edges is what guarantees "earlier in the same chain" -
    /// never a sibling branch, a descendant, another root, or the consumer itself.
    /// </summary>
    private static bool TargetSlotsResolveToAnEarlierProducer(IReadOnlyList<EffectSpec> effects)
    {
        var producerIdsBySlotName = new Dictionary<string, List<string>>(StringComparer.Ordinal);
        var branchEdgesById = BuildBranchEdgesById(effects);

        foreach (var effect in effects)
        {
            var slotName = effect.TargetSlotName?.Trim();
            if (string.IsNullOrEmpty(slotName))
            {
                continue;
            }

            if (!producerIdsBySlotName.TryGetValue(slotName, out var producerIds))
            {
                producerIds = [];
                producerIdsBySlotName[slotName] = producerIds;
            }

            producerIds.Add(effect.Id?.Trim() ?? string.Empty);
        }

        if (producerIdsBySlotName.Values.Any(producerIds => producerIds.Count > 1))
        {
            return false;
        }

        foreach (var effect in effects)
        {
            var slotName = effect.ChainTargetSlotName?.Trim();
            if (string.IsNullOrEmpty(slotName))
            {
                continue;
            }

            if (!producerIdsBySlotName.TryGetValue(slotName, out var producerIds))
            {
                return false;
            }

            var consumerId = effect.Id?.Trim() ?? string.Empty;
            if (!producerIds.Any(producerId => BranchReaches(producerId, consumerId, branchEdgesById)))
            {
                return false;
            }
        }

        return true;
    }

    private static Dictionary<string, string[]> BuildBranchEdgesById(IReadOnlyList<EffectSpec> effects)
    {
        var branchEdgesById = new Dictionary<string, string[]>(StringComparer.Ordinal);

        foreach (var effect in effects)
        {
            // A duplicate id is the uniqueness rule's business. Building the map by index keeps this check
            // from throwing on the very input another rule is already rejecting.
            branchEdgesById[effect.Id?.Trim() ?? string.Empty] = new[]
            {
                effect.OnSuccessEffectId?.Trim(),
                effect.OnFailureEffectId?.Trim(),
            }
                .Where(target => !string.IsNullOrWhiteSpace(target))
                .Cast<string>()
                .ToArray();
        }

        return branchEdgesById;
    }

    private static bool BranchReaches(
        string startId,
        string targetId,
        IReadOnlyDictionary<string, string[]> branchEdgesById)
    {
        if (string.Equals(startId, targetId, StringComparison.Ordinal))
        {
            return false;
        }

        var visited = new HashSet<string>(StringComparer.Ordinal) { startId };
        var pending = new Stack<string>();
        pending.Push(startId);

        while (pending.Count > 0)
        {
            var currentId = pending.Pop();
            if (!branchEdgesById.TryGetValue(currentId, out var nextIds))
            {
                continue;
            }

            foreach (var nextId in nextIds)
            {
                if (string.Equals(nextId, targetId, StringComparison.Ordinal))
                {
                    return true;
                }

                if (visited.Add(nextId))
                {
                    pending.Push(nextId);
                }
            }
        }

        return false;
    }

    /// <summary>
    /// "Reveal the top card of your deck, then summon it" used to work because a chained step with no
    /// selection of its own fell back to the cards the previous step revealed. That inference is gone, so a
    /// branch target of a <see cref="RevealTimingMode.RevealFirst"/> step has to say what it acts on: the
    /// reveal's published slot (Chain Targets) or its own target rules/counts.
    /// </summary>
    private static bool RevealFirstBranchTargetsNameTheirTargets(IReadOnlyList<EffectSpec> effects)
    {
        var effectById = new Dictionary<string, EffectSpec>(StringComparer.Ordinal);
        foreach (var effect in effects)
        {
            effectById[effect.Id?.Trim() ?? string.Empty] = effect;
        }

        foreach (var effect in effects)
        {
            if (effect.RevealTimingMode != RevealTimingMode.RevealFirst)
            {
                continue;
            }

            foreach (var branchTargetId in (string?[])[effect.OnSuccessEffectId?.Trim(), effect.OnFailureEffectId?.Trim()])
            {
                if (string.IsNullOrWhiteSpace(branchTargetId)
                    || !effectById.TryGetValue(branchTargetId, out var branchTarget)
                    || branchTarget.ExecutionTargetSource != EffectExecutionTargetSource.SelectedTargets)
                {
                    continue;
                }

                var declaresSelection = branchTarget.TargetRules.AutoSelectAllValidTargets
                    || branchTarget.TargetRules.Rules.Count > 0
                    || branchTarget.TargetRules.ExactTargetCount.HasValue
                    || branchTarget.TargetRules.MinimumTargetCount.HasValue
                    || branchTarget.TargetRules.MaximumTargetCount.HasValue
                    || branchTarget.MoveCardActions.Any(action =>
                        action.Operation == MoveCardOperationType.Move && action.SourceZone is not null);

                if (!declaresSelection)
                {
                    return false;
                }
            }
        }

        return true;
    }

    private static bool BranchTargetsMustReferenceEntryEffects(IReadOnlyList<EffectSpec> effects)
    {
        // Built by index for the same reason as the cycle check: duplicate or missing ids are another rule's
        // report, and this check must not convert that report into an exception.
        var effectById = new Dictionary<string, EffectSpec>(StringComparer.Ordinal);
        foreach (var effect in effects)
        {
            effectById[effect.Id?.Trim() ?? string.Empty] = effect;
        }

        foreach (var effect in effects)
        {
            var onSuccess = effect.OnSuccessEffectId?.Trim();
            if (!string.IsNullOrWhiteSpace(onSuccess)
                && effectById.TryGetValue(onSuccess, out var successTarget)
                && !successTarget.IsSubordinate)
            {
                return false;
            }

            var onFailure = effect.OnFailureEffectId?.Trim();
            if (!string.IsNullOrWhiteSpace(onFailure)
                && effectById.TryGetValue(onFailure, out var failureTarget)
                && !failureTarget.IsSubordinate)
            {
                return false;
            }
        }

        return true;
    }

    private static bool DetectCycle(
        string nodeId,
        IReadOnlyDictionary<string, string[]> branchEdgesById,
        HashSet<string> visited,
        HashSet<string> recursionStack)
    {
        if (!visited.Add(nodeId))
        {
            return recursionStack.Contains(nodeId);
        }

        recursionStack.Add(nodeId);

        if (branchEdgesById.TryGetValue(nodeId, out var targets))
        {
            foreach (var targetId in targets)
            {
                if (DetectCycle(targetId, branchEdgesById, visited, recursionStack))
                {
                    return true;
                }
            }
        }

        recursionStack.Remove(nodeId);
        return false;
    }

    private static bool HasValidLocationSelector(EffectTargetRule rule)
    {
        var selector = rule.LocationSelector;
        if (selector is null || selector.Kind == EffectTargetLocationSelectorKind.Any)
        {
            return true;
        }

        return selector.Kind switch
        {
            EffectTargetLocationSelectorKind.SupportSlotIndex =>
                rule.InZone == PlayerZone.SupportZone
                && selector.SupportSlotIndex.HasValue
                && selector.SupportSlotIndex.Value >= 0,
            EffectTargetLocationSelectorKind.DeckTop =>
                rule.InZone == PlayerZone.Deck,
            _ => false,
        };
    }

    private static bool HasValidPredicateValuePayload(ZoneCardPropertyPredicate value)
    {
        var hasValue = !string.IsNullOrWhiteSpace(value.Value);
        var hasValues = value.Values is { Count: > 0 };

        return value.Operator switch
        {
            ZoneCardPredicateOperator.In => hasValues || value.Property == ZoneCardProperty.Type,
            ZoneCardPredicateOperator.Equals => hasValue || value.Property == ZoneCardProperty.Self,
            ZoneCardPredicateOperator.NotEquals => hasValue || value.Property == ZoneCardProperty.Self,
            ZoneCardPredicateOperator.Contains => hasValue,
            ZoneCardPredicateOperator.GreaterThan => hasValue,
            ZoneCardPredicateOperator.GreaterThanOrEqual => hasValue,
            ZoneCardPredicateOperator.LessThan => hasValue,
            ZoneCardPredicateOperator.LessThanOrEqual => hasValue,
            _ => false,
        };
    }

    private static bool UsesSupportedPredicatePropertiesOnly(EffectSpec effect)
    {
        return EnumerateEffectPredicates(effect).All(predicate =>
            predicate.Property is ZoneCardProperty.Self
                or ZoneCardProperty.Name
                or ZoneCardProperty.Trait
                or ZoneCardProperty.Type
                or ZoneCardProperty.Color
                or ZoneCardProperty.Power
                or ZoneCardProperty.Damage
                or ZoneCardProperty.Health
                or ZoneCardProperty.CurrentHealth
                or ZoneCardProperty.IsRested);
    }

    private static IEnumerable<ZoneCardPropertyPredicate> EnumerateEffectPredicates(EffectSpec effect)
    {
        foreach (var rule in effect.TargetRules.Rules)
        {
            foreach (var predicate in rule.Restriction.Predicates ?? [])
            {
                yield return predicate;
            }
        }

        if (effect.RevealPostConditionPredicate is not null)
        {
            yield return effect.RevealPostConditionPredicate;
        }

        foreach (var predicate in effect.RevealPostConditionRestriction?.Predicates ?? [])
        {
            yield return predicate;
        }

        foreach (var restriction in effect.RevealPostConditionRuleSet?.Restrictions ?? [])
        {
            foreach (var predicate in restriction.Predicates ?? [])
            {
                yield return predicate;
            }
        }

        foreach (var contextRule in effect.ContextRules)
        {
            foreach (var requirement in contextRule.Player?.InZoneRequirements?.Requirements ?? [])
            {
                foreach (var predicate in requirement.Restriction.Predicates ?? [])
                {
                    yield return predicate;
                }
            }

            foreach (var requirement in contextRule.Opponent?.InZoneRequirements?.Requirements ?? [])
            {
                foreach (var predicate in requirement.Restriction.Predicates ?? [])
                {
                    yield return predicate;
                }
            }
        }
    }
}
