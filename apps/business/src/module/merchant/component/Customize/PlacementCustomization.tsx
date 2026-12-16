import type { SdkConfig } from "@frak-labs/backend-elysia/domain/merchant";
import type { Currency } from "@frak-labs/core-sdk";
import { Card } from "@frak-labs/design-system/components/Card";
import { Input } from "@frak-labs/design-system/components/Input";
import { Stack } from "@frak-labs/design-system/components/Stack";
import {
    type ReactNode,
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { PreviewWrapper } from "@/module/common/component/PreviewWrapper";
import { EditField } from "@/module/forms/EditField";
import { Form, FormControl, FormField } from "@/module/forms/Form";
import { useMerchant } from "@/module/merchant/hook/useMerchant";
import { useMerchantUpdate } from "@/module/merchant/hook/useMerchantUpdate";
import { useCustomizeSection } from "../saveRegistry";
import {
    AdvancedDisclosure,
    ComponentFields,
    ComponentImagePicker,
    ComponentPreview,
    ComponentStyleFields,
    ComponentsCardHeader,
    ComponentTypeTabs,
    WordingLangTabs,
} from "./ComponentEditor";
import {
    componentsToFormValues,
    formValuesToComponents,
} from "./fields/fieldDefaults";
import { CUSTOM_CSS_ENABLED } from "./flags";
import { DeletePlacementPanel, PlacementCssPanel } from "./PlacementPanels";
import { RewardKindField } from "./RewardKindField";
import type {
    ComponentSettingsFormValues,
    ComponentType,
    WordingLang,
} from "./types";
import {
    choiceToRewardKind,
    rewardKindToChoice,
    updatePlacement,
    valueOrUndefined,
} from "./utils";
import { WordingPresets } from "./WordingPresets";

export function PlacementCustomization({
    merchantId,
    placementId,
    sdkConfig,
    shopName,
    placementSelector,
    onDelete,
}: {
    merchantId: string;
    placementId: string;
    sdkConfig: SdkConfig;
    shopName: string;
    placementSelector: ReactNode;
    onDelete: () => void;
}) {
    const placement = sdkConfig.placements?.[placementId];

    if (!placement) return null;

    return (
        <>
            <PlacementSettingsPanel
                merchantId={merchantId}
                placementId={placementId}
                sdkConfig={sdkConfig}
                shopName={shopName}
                placementSelector={placementSelector}
                onDelete={onDelete}
            />
            {CUSTOM_CSS_ENABLED && (
                <PlacementCssPanel
                    merchantId={merchantId}
                    placementId={placementId}
                    sdkConfig={sdkConfig}
                />
            )}
        </>
    );
}

function getPlacementFormValues(
    sdkConfig: SdkConfig,
    placementId: string
): ComponentSettingsFormValues {
    const placement = sdkConfig.placements?.[placementId];
    return {
        targetInteraction: placement?.targetInteraction ?? "",
        rewardKind: rewardKindToChoice(placement?.rewardKind),
        ...componentsToFormValues(placement?.components),
    };
}

function PlacementSettingsPanel({
    merchantId,
    placementId,
    sdkConfig,
    shopName,
    placementSelector,
    onDelete,
}: {
    merchantId: string;
    placementId: string;
    sdkConfig: SdkConfig;
    shopName: string;
    placementSelector: ReactNode;
    onDelete: () => void;
}) {
    const { t } = useTranslation();
    const { data: merchant } = useMerchant({ merchantId });
    const { mutateAsync: editSdkConfig, isSuccess } = useMerchantUpdate({
        merchantId,
        target: "sdk-config",
    });

    const [selectedComponent, setSelectedComponent] =
        useState<ComponentType>("buttonShare");
    const [activeLang, setActiveLang] = useState<WordingLang>("default");
    const [advancedOpen, setAdvancedOpen] = useState(false);

    const values = useMemo(
        () => getPlacementFormValues(sdkConfig, placementId),
        [sdkConfig.placements, placementId]
    );

    const form = useForm<ComponentSettingsFormValues>({
        values,
    });

    // Only a store that can sell subscriptions has a choice to make; a choice
    // already saved stays editable after the provider is disconnected.
    const showRewardKind =
        Boolean(merchant?.subscriptionProvider) || values.rewardKind !== "all";

    useEffect(() => {
        if (!isSuccess) return;
        form.reset(form.getValues());
    }, [isSuccess, form.reset, form.getValues, form]);

    const onSubmit = useCallback(
        (currentValues: ComponentSettingsFormValues) =>
            editSdkConfig({
                placements: updatePlacement(
                    sdkConfig,
                    placementId,
                    (placement) => ({
                        ...placement,
                        components: {
                            ...placement?.components,
                            ...formValuesToComponents(
                                currentValues,
                                placementId
                            ),
                        },
                        targetInteraction: valueOrUndefined(
                            currentValues.targetInteraction
                        ),
                        rewardKind: choiceToRewardKind(
                            currentValues.rewardKind
                        ),
                    })
                ),
            }),
        [editSdkConfig, sdkConfig, placementId]
    );

    useCustomizeSection(`placement-${placementId}-settings`, form, onSubmit);

    return (
        <Form {...form}>
            <Card radius="m">
                <Stack space="m">
                    <ComponentsCardHeader
                        placementSelector={placementSelector}
                    />

                    <FormField
                        control={form.control}
                        name="targetInteraction"
                        rules={{
                            maxLength: {
                                value: 200,
                                message: t(
                                    "customize.components.targetInteraction.error"
                                ),
                            },
                        }}
                        render={({ field }) => (
                            <EditField>
                                <FormControl>
                                    <Input
                                        variant="bare"
                                        tone="muted"
                                        maxLength={200}
                                        placeholder={"purchase_completed"}
                                        label={t(
                                            "customize.components.targetInteraction.label"
                                        )}
                                        hint={t(
                                            "customize.components.targetInteraction.hint"
                                        )}
                                        {...field}
                                    />
                                </FormControl>
                            </EditField>
                        )}
                    />

                    {showRewardKind && <RewardKindField form={form} />}

                    <ComponentTypeTabs
                        selected={selectedComponent}
                        onSelect={setSelectedComponent}
                    />

                    <WordingLangTabs
                        selected={activeLang}
                        onSelect={setActiveLang}
                    />

                    <PreviewWrapper label={t("customize.components.preview")}>
                        <ComponentPreview
                            selectedComponent={selectedComponent}
                            form={form}
                            currency={(sdkConfig.currency ?? "eur") as Currency}
                            shopName={shopName}
                            lang={activeLang}
                            configLang={sdkConfig.lang}
                        />
                    </PreviewWrapper>

                    <WordingPresets
                        componentType={selectedComponent}
                        form={form}
                        currency={(sdkConfig.currency ?? "eur") as Currency}
                        shopName={shopName}
                    />

                    <ComponentImagePicker
                        selectedComponent={selectedComponent}
                        form={form}
                        merchantId={merchantId}
                    />

                    <AdvancedDisclosure
                        label={t("customize.components.advanced")}
                        isOpen={advancedOpen}
                        onToggle={() => setAdvancedOpen(!advancedOpen)}
                    >
                        <ComponentFields
                            selectedComponent={selectedComponent}
                            form={form}
                            lang={activeLang}
                        />
                    </AdvancedDisclosure>

                    <ComponentStyleFields
                        selectedComponent={selectedComponent}
                        form={form}
                        lang={activeLang}
                        configLang={sdkConfig.lang}
                        tier={placementId}
                    />

                    <DeletePlacementPanel
                        merchantId={merchantId}
                        placementId={placementId}
                        sdkConfig={sdkConfig}
                        onDelete={onDelete}
                    />
                </Stack>
            </Card>
        </Form>
    );
}
