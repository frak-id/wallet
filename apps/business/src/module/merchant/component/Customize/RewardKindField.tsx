import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import type { UseFormReturn } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { SegmentedTabs } from "./SegmentedTabs";
import { type ComponentSettingsFormValues, REWARD_KIND_CHOICES } from "./types";

export function RewardKindField({
    form,
}: {
    form: UseFormReturn<ComponentSettingsFormValues>;
}) {
    const { t } = useTranslation();

    return (
        <Stack space="xs">
            <Text variant="bodySmall" weight="medium">
                {t("customize.components.rewardKind.label")}
            </Text>
            <SegmentedTabs
                value={form.watch("rewardKind")}
                options={REWARD_KIND_CHOICES}
                labelFor={(choice) =>
                    t(`customize.components.rewardKind.${choice}`)
                }
                onSelect={(choice) =>
                    form.setValue("rewardKind", choice, { shouldDirty: true })
                }
                testId="reward-kind"
            />
            <Text variant="caption" color="tertiary">
                {t("customize.components.rewardKind.hint")}
            </Text>
        </Stack>
    );
}
