namespace ProjectHiddenVillage.Server.Api.Services.Games;

/// <summary>
/// "Ready your summon card" only means something while the summon card is rested: that flag is what a normal
/// summon spends, and the Refresh phase is the only other thing that readies it.
///
/// An activation that would ready an already-ready summon card is refused here. The response mapper publishes
/// that verdict as the chip's disabled reason and the registry refuses a direct submit with the same reason, so
/// the UI and the engine cannot disagree - the shape <see cref="ChakraRecoveryRules"/> uses for Recovery.
///
/// A readiness payload that rides along with something else - another payload on the same node, or a node that
/// branches on to further steps - is never refused here: its execute is a silent no-op for the readiness part,
/// so the action it belongs to (and the rest of its chain) still resolves.
/// </summary>
public static class SummonCardReadinessRules
{
    public const string SelfAlreadyReadyReason = "Your summon card is already ready.";
    public const string OtherAlreadyReadyReason = "The summon card is already ready.";

    public static bool CanActivate(
        GameState state,
        string actingPlayerId,
        EffectSpec effectSpec,
        out string? disabledReason)
    {
        disabledReason = null;

        if (!IsStandaloneReadinessPayload(effectSpec))
        {
            return true;
        }

        if (WouldReadyAnySummonCard(state, actingPlayerId, effectSpec))
        {
            return true;
        }

        disabledReason = effectSpec.SummonCardReadiness.All(row => row.TargetRange == EffectTargetRange.Self)
            ? SelfAlreadyReadyReason
            : OtherAlreadyReadyReason;
        return false;
    }

    /// <summary>
    /// True when the readiness rows are the node's whole payload and the node leads nowhere else: a branch
    /// target could still do something, so such a node keeps its activation and the readiness itself no-ops.
    /// </summary>
    public static bool IsStandaloneReadinessPayload(EffectSpec effectSpec)
    {
        return effectSpec.SummonCardReadiness.Count > 0
            && effectSpec.ChakraAdjustments.Count == 0
            && effectSpec.SummonCardFlips.Count == 0
            && effectSpec.FaceStateLocks.Count == 0
            && string.IsNullOrWhiteSpace(effectSpec.OnSuccessEffectId)
            && string.IsNullOrWhiteSpace(effectSpec.OnFailureEffectId);
    }

    /// <summary>
    /// Whether at least one targeted player still has a rested summon card, i.e. whether readying it would
    /// change anything at all.
    /// </summary>
    public static bool WouldReadyAnySummonCard(GameState state, string actingPlayerId, EffectSpec effectSpec)
    {
        return effectSpec.SummonCardReadiness.Any(row =>
            EffectTargetRangePlayers.Resolve(state, actingPlayerId, row.TargetRange)
                .Any(player => !state.IsSummonCardReady(player.PlayerId)));
    }
}
