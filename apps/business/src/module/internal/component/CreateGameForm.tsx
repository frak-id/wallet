import { Input } from "@frak-labs/design-system/components/Input";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useMyMerchants } from "@/module/dashboard/hooks/useMyMerchants";
import { useCreateGame } from "../api";
import { nextHour, toLocalInput } from "../format";
import { pairGrid } from "../internal.css";
import {
    ActionForm,
    AmountInput,
    FormActions,
    LocalTimeFields,
    OptionSelect,
    Panel,
    useFields,
} from "./ui";

const CODE_LENGTH = 6;
const NO_SPONSOR = "none";
const DAY_MS = 24 * 60 * 60 * 1000;

export function CreateGameForm({ onClose }: { onClose: () => void }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { merchants } = useMyMerchants();
    const create = useCreateGame();
    const { values, set, bind } = useFields(() => {
        const start = nextHour();
        return {
            code: "",
            reward: "",
            budget: "",
            startsAt: toLocalInput(start),
            endsAt: toLocalInput(new Date(start.getTime() + 7 * DAY_MS)),
            prizeAmount: "",
            prizeDescription: "",
            sponsor: NO_SPONSOR,
            unlockDays: "30",
        };
    });

    function submit() {
        create.mutate(
            {
                code: values.code.trim() || undefined,
                reward: Number(values.reward),
                budget: Number(values.budget),
                startsAt: new Date(values.startsAt),
                endsAt: new Date(values.endsAt),
                prizeAmount: Number(values.prizeAmount),
                prizeDescription: values.prizeDescription.trim() || undefined,
                sponsorMerchantId:
                    values.sponsor === NO_SPONSOR ? undefined : values.sponsor,
                unlockDays: Number(values.unlockDays),
            },
            {
                onSuccess: ({ id }) =>
                    navigate({
                        to: "/internal/game/$gameId",
                        params: { gameId: id },
                    }),
            }
        );
    }

    return (
        <Panel title={t("internal.game.create.title")}>
            <ActionForm onSubmit={submit}>
                <div className={pairGrid}>
                    <Input
                        label={t("internal.game.create.code")}
                        placeholder={t("internal.game.create.codePlaceholder")}
                        maxLength={CODE_LENGTH}
                        {...bind("code")}
                        onChange={(e) =>
                            set("code")(e.target.value.toUpperCase())
                        }
                    />
                    <OptionSelect
                        label={t("internal.game.create.sponsor")}
                        value={values.sponsor}
                        onChange={set("sponsor")}
                        options={[
                            {
                                value: NO_SPONSOR,
                                label: t("internal.game.create.noSponsor"),
                            },
                            ...merchants.map(({ id, name }) => ({
                                value: id,
                                label: name,
                            })),
                        ]}
                    />
                </div>
                <LocalTimeFields>
                    <Input
                        label={t("internal.game.create.startsAt")}
                        type="datetime-local"
                        required
                        {...bind("startsAt")}
                    />
                    <Input
                        label={t("internal.game.create.endsAt")}
                        type="datetime-local"
                        required
                        {...bind("endsAt")}
                    />
                </LocalTimeFields>
                <div className={pairGrid}>
                    <AmountInput
                        label={t("internal.game.create.prizeAmount")}
                        {...bind("prizeAmount")}
                    />
                    <Input
                        label={t("internal.game.create.prizeDescription")}
                        maxLength={500}
                        {...bind("prizeDescription")}
                    />
                    <AmountInput
                        label={t("internal.game.create.reward")}
                        hint={t("internal.game.create.rewardHint")}
                        {...bind("reward")}
                    />
                    <AmountInput
                        label={t("internal.form.budget")}
                        {...bind("budget")}
                    />
                    <AmountInput
                        label={t("internal.form.unlockDays")}
                        step="1"
                        {...bind("unlockDays")}
                    />
                </div>
                <FormActions
                    mutation={create}
                    submitLabel={t("internal.game.create.submit")}
                    stepUp
                    onCancel={onClose}
                />
            </ActionForm>
        </Panel>
    );
}
