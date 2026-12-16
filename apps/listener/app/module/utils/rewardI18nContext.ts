/** The `reward` i18n context becomes `rewardPlan` for a subscription plan, whose copy must not promise a payout per purchase. */
export function rewardI18nContext(
    context: string | undefined,
    isPlan: boolean
): string | undefined {
    return isPlan && context === "reward" ? "rewardPlan" : context;
}
