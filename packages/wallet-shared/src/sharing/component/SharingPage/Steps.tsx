import { NumberedCircle } from "@frak-labs/design-system/components/NumberedCircle";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import * as styles from "./sharingPage.css";
import { hasPlanBreakdown, type SharingReward, type SharingT } from "./types";

type Step2Variant = "min" | "product" | "min_product";

/**
 * Step 2's i18next context key. Contexts don't compose, so every combination is
 * enumerated as a distinct key, a plan's own included.
 */
export function getStep2Context(
    isProductScoped: boolean,
    minPurchaseAmount: string | undefined,
    isPlan = false
): Step2Variant | `plan_${Step2Variant}` | "plan" | undefined {
    const variant: Step2Variant | undefined = isProductScoped
        ? minPurchaseAmount
            ? "min_product"
            : "product"
        : minPurchaseAmount
          ? "min"
          : undefined;
    if (!isPlan) return variant;
    return variant ? `plan_${variant}` : "plan";
}

/**
 * The three-step "how it works" list. Each step is two keys, `title` and
 * `description`; i18next contexts fall back to the base key, so only the variants
 * that actually differ are translated.
 */
export function Steps({ reward, t }: { reward: SharingReward; t: SharingT }) {
    if (reward.status === "empty") return null;

    const ready = reward.status === "ready" ? reward : undefined;
    const minPurchaseAmount = ready?.minPurchaseAmount;
    const isProductScoped = ready?.isProductScoped === true;
    const isPlan = hasPlanBreakdown(reward);
    const step2Context = getStep2Context(
        isProductScoped,
        minPurchaseAmount,
        isPlan
    );
    const step2Description = step2Context
        ? { context: step2Context, minAmount: minPurchaseAmount }
        : undefined;
    // A plan's title never names the minimum, so it has no `plan_min` keys.
    const step2Title = isPlan
        ? { context: isProductScoped ? "plan_product" : "plan" }
        : step2Description;

    // appended to step 3 rather than replacing its description
    const lockupNote =
        ready?.lockupDurationDays != null
            ? t("sdk.sharingPage.steps.3.lockup", {
                  lockupInDay: ready.lockupDurationDays,
              })
            : undefined;

    return (
        <Stack as="section" space="m">
            <ol className={styles.stepper}>
                <Step
                    number={1}
                    connector="dark"
                    title={t("sdk.sharingPage.steps.1.title")}
                    descriptions={[t("sdk.sharingPage.steps.1.description")]}
                />
                <Step
                    number={2}
                    connector="default"
                    title={t("sdk.sharingPage.steps.2.title", step2Title)}
                    descriptions={[
                        t(
                            "sdk.sharingPage.steps.2.description",
                            step2Description
                        ),
                    ]}
                />
                <Step
                    number={3}
                    title={t("sdk.sharingPage.steps.3.title")}
                    descriptions={[
                        t("sdk.sharingPage.steps.3.description"),
                        lockupNote,
                    ]}
                />
            </ol>
        </Stack>
    );
}

/** One numbered step: a title plus description lines, falsy lines skipped. */
function Step({
    number,
    connector,
    title,
    descriptions,
}: {
    number: number;
    connector?: "default" | "dark";
    title: string;
    descriptions: (string | undefined)[];
}) {
    return (
        <li className={styles.stepItem}>
            <NumberedCircle number={number} color="filled" />
            {connector === "dark" && (
                <span className={styles.stepConnectorDark} />
            )}
            {connector === "default" && (
                <span className={styles.stepConnector} />
            )}
            <Stack space="xxs">
                <Text variant="bodySmall" weight="semiBold">
                    {title}
                </Text>
                {descriptions
                    .filter((line): line is string => Boolean(line))
                    .map((line) => (
                        <Text
                            key={line}
                            variant="bodySmall"
                            className={styles.stepDescription}
                        >
                            {line}
                        </Text>
                    ))}
            </Stack>
        </li>
    );
}
