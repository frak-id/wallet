import type { PromotionAdmin } from "@frak-labs/backend-elysia/orchestration/schemas";
import { FieldLabel } from "@frak-labs/design-system/components/FieldLabel";
import { Input } from "@frak-labs/design-system/components/Input";
import { Notice } from "@frak-labs/design-system/components/Notice";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    promotionMerchantsQueryOptions,
    useCreatePromotion,
    useUpdatePromotion,
} from "../api";
import { pairGrid } from "../internal.css";
import {
    diffPromotion,
    initialDraft,
    initialScope,
    PROMOTION_RECIPIENTS,
    type PromotionIssue,
    toPromotionFields,
    validatePromotion,
} from "../promotionForm";
import { BrandPicker } from "./BrandPicker";
import {
    ActionForm,
    AmountInput,
    CheckboxRow,
    FormActions,
    LocalTimeFields,
    OptionSelect,
    Panel,
    useFields,
} from "./ui";

type Scope = "all" | "selected";

/** Creates a promotion, or edits `promotion` (its code is immutable). */
export function PromotionForm({
    promotion,
    onClose,
}: {
    promotion?: PromotionAdmin;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const { data: brands } = useSuspenseQuery(promotionMerchantsQueryOptions());
    const creating = !promotion;
    const create = useCreatePromotion();
    const update = useUpdatePromotion(promotion?.id ?? "");
    const mutation = creating ? create : update;
    const [initial] = useState(() => ({
        draft: initialDraft(promotion),
        scope: initialScope(promotion),
    }));
    const { values, set, bind } = useFields(() => initial.draft);
    const [scope, setScope] = useState(initial.scope);
    const recipientsLabelId = useId();
    const [issues, setIssues] = useState<PromotionIssue[]>([]);

    function submit() {
        const found = validatePromotion(values, scope, {
            creating,
            spent: promotion?.budgetUsed ?? 0,
        });
        setIssues(found);
        if (found.length > 0) return;
        const options = { onSuccess: onClose };
        if (creating) {
            create.mutate(
                {
                    code: values.code,
                    ...toPromotionFields(values, scope),
                },
                options
            );
            return;
        }
        const changes = diffPromotion(initial, values, scope);
        if (Object.keys(changes).length === 0) onClose();
        else update.mutate(changes, options);
    }

    function toggleRecipient(
        recipient: (typeof PROMOTION_RECIPIENTS)[number],
        checked: boolean
    ) {
        setScope((current) => ({
            ...current,
            recipients: checked
                ? [...current.recipients, recipient]
                : current.recipients.filter((item) => item !== recipient),
        }));
    }

    return (
        <Panel
            title={
                creating
                    ? t("internal.promotions.form.createTitle")
                    : t("internal.promotions.form.editTitle", {
                          code: promotion.code,
                      })
            }
        >
            <ActionForm onSubmit={submit}>
                <div className={pairGrid}>
                    <Input
                        label={t("internal.promotions.form.code")}
                        hint={t("internal.promotions.form.codeHint")}
                        maxLength={32}
                        required
                        disabled={!creating}
                        value={values.code}
                        onChange={(event) =>
                            set("code")(event.target.value.toUpperCase())
                        }
                    />
                    <Input
                        label={t("internal.promotions.form.name")}
                        maxLength={80}
                        required
                        {...bind("name")}
                    />
                    <AmountInput
                        label={t("internal.promotions.form.multiplier")}
                        hint={t("internal.promotions.form.multiplierHint")}
                        step="any"
                        {...bind("multiplier")}
                    />
                    <AmountInput
                        label={t("internal.form.budget")}
                        {...bind("budget")}
                    />
                </div>
                <LocalTimeFields>
                    <Input
                        label={t("internal.promotions.form.startsAt")}
                        type="datetime-local"
                        required
                        {...bind("startsAt")}
                    />
                    <Input
                        label={t("internal.promotions.form.endsAt")}
                        type="datetime-local"
                        required
                        {...bind("endsAt")}
                    />
                </LocalTimeFields>
                <div className={pairGrid}>
                    <FieldLabel
                        label={
                            <span id={recipientsLabelId}>
                                {t("internal.promotions.form.recipients")}
                            </span>
                        }
                    >
                        <Stack
                            space="none"
                            role="group"
                            aria-labelledby={recipientsLabelId}
                        >
                            {PROMOTION_RECIPIENTS.map((recipient) => (
                                <CheckboxRow
                                    key={recipient}
                                    label={t(
                                        `internal.promotions.recipient.${recipient}`
                                    )}
                                    checked={scope.recipients.includes(
                                        recipient
                                    )}
                                    onChange={(checked) =>
                                        toggleRecipient(recipient, checked)
                                    }
                                />
                            ))}
                        </Stack>
                    </FieldLabel>
                    <OptionSelect<Scope>
                        label={t("internal.promotions.form.scope")}
                        value={scope.allBrands ? "all" : "selected"}
                        onChange={(next) =>
                            setScope((current) => ({
                                ...current,
                                allBrands: next === "all",
                            }))
                        }
                        options={[
                            {
                                value: "all",
                                label: t("internal.promotions.scope.all"),
                            },
                            {
                                value: "selected",
                                label: t("internal.promotions.scope.selected"),
                            },
                        ]}
                    />
                </div>
                {!scope.allBrands && (
                    <BrandPicker
                        brands={brands}
                        selected={scope.merchantIds}
                        onChange={(merchantIds) =>
                            setScope((current) => ({
                                ...current,
                                merchantIds,
                            }))
                        }
                    />
                )}
                {issues.map((issue) => (
                    <Notice key={issue} tone="warning" role="alert">
                        {t(`internal.promotions.issue.${issue}`)}
                    </Notice>
                ))}
                <FormActions
                    mutation={mutation}
                    submitLabel={
                        creating
                            ? t("internal.promotions.form.create")
                            : t("internal.promotions.form.save")
                    }
                    stepUp
                    onCancel={onClose}
                />
            </ActionForm>
        </Panel>
    );
}
