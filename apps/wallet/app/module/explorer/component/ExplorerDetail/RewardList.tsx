import { Box } from "@frak-labs/design-system/components/Box";
import { Inline } from "@frak-labs/design-system/components/Inline";
import { Spread } from "@frak-labs/design-system/components/Spread";
import { Text } from "@frak-labs/design-system/components/Text";
import { CalendarIcon, CoinsIcon } from "@frak-labs/design-system/icons";
import type { DefaultTranslationKey } from "@frak-labs/wallet-shared/types";
import type { TFunction } from "i18next";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { useTranslation } from "react-i18next";
import { InfoCard, InfoRow } from "@/module/common/component/InfoCard";
import type { CampaignView } from "../../campaignView";
import { type InfoRowModel, infoRows } from "../../infoRows";
import { planAmount } from "../../planAmount";
import type { PurchaseOffer, RewardOffer } from "../../rewardOffer";
import { Disclosure } from "./Disclosure";
import * as styles from "./RewardList.css";
import {
    type PlanColumn,
    PlanRewardTable,
    type RewardColumn,
    RewardTable,
} from "./RewardTable";

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

type RowSpec = {
    label: DefaultTranslationKey;
    note: (purchase: PurchaseOffer) => DefaultTranslationKey;
};

const purchaseRow = {
    welcome: {
        label: "explorer.rewardList.welcome",
        note: (purchase) =>
            purchase.source === "welcome" && !purchase.cashback
                ? "explorer.offer.welcomeBonusOnlyNote"
                : "explorer.offer.welcomeBonusNote",
    },
    friend: {
        label: "explorer.rewardList.friend",
        note: () => "explorer.rewardList.friendNote",
    },
    standard: {
        label: "explorer.rewardList.standard",
        note: () => "explorer.rewardList.standardNote",
    },
} satisfies Record<PurchaseOffer["source"], RowSpec>;

const rewardIcon = { icon: CoinsIcon, size: 16 };

const factIcon: Partial<
    Record<InfoRowModel["kind"], { icon: IconComponent; size: number }>
> = {
    endDate: { icon: CalendarIcon, size: 14 },
};

function purchaseColumns(
    purchase: PurchaseOffer,
    t: TFunction
): RewardColumn[] {
    const cashbackLabel = t("explorer.rewardTable.cashback");
    if (purchase.source !== "welcome") {
        return [
            { label: cashbackLabel, reward: purchase.cashback, yours: true },
        ];
    }
    const { cashback, welcomeBonus } = purchase;
    return [
        ...(cashback
            ? [{ label: cashbackLabel, reward: cashback, yours: true }]
            : []),
        {
            label: t("explorer.rewardTable.welcomeBonus"),
            reward: welcomeBonus,
            yours: true,
        },
    ];
}

/** The share table's columns, read per plan step instead of from the first payment. */
function planShareColumns(columns: RewardColumn[]): PlanColumn[] {
    return columns.map(({ label, yours }) => ({
        label,
        audience: yours ? "referrer" : "referee",
        yours,
    }));
}

export function RewardList({
    view,
    offer,
    merchantName,
}: {
    view: CampaignView;
    offer: RewardOffer;
    merchantName: string;
}) {
    const { t } = useTranslation();
    const { purchase, share } = offer;
    const minPurchase = view.minPurchaseAmount;
    const facts = infoRows(view, t);

    const shareColumns: RewardColumn[] = view.referrer
        ? [
              {
                  label: t("explorer.rewardTable.you"),
                  reward: view.referrer,
                  yours: true,
              },
              ...(view.referee
                  ? [
                        {
                            label: t("explorer.rewardTable.friend"),
                            reward: view.referee,
                            yours: false,
                        },
                    ]
                  : []),
          ]
        : [];

    const purchaseSpec = purchase && purchaseRow[purchase.source];
    const endDate = facts.filter((fact) => fact.kind === "endDate");
    const hasShareRow = !!share && shareColumns.length > 0;

    return (
        <InfoCard>
            {!hasShareRow &&
                endDate.map((fact) => <FactRow key={fact.kind} {...fact} />)}
            {purchase && purchaseSpec && (
                <Disclosure
                    label={t(purchaseSpec.label)}
                    value={
                        <RowValue {...rewardIcon}>
                            {planAmount(t, purchase.amount, purchase)}
                        </RowValue>
                    }
                >
                    <PanelBody>
                        {view.subscription ? (
                            <PlanRewardTable
                                stepsLabel={t(
                                    "explorer.rewardTable.yourSubscription"
                                )}
                                subscription={view.subscription}
                                columns={[
                                    {
                                        label: t(
                                            "explorer.rewardTable.cashback"
                                        ),
                                        audience: "referee",
                                        yours: true,
                                    },
                                ]}
                            />
                        ) : (
                            <RewardTable
                                rangeLabel={t(
                                    "explorer.rewardTable.yourBasket"
                                )}
                                columns={purchaseColumns(purchase, t)}
                                minPurchase={minPurchase}
                            />
                        )}
                        <Text variant="caption" color="secondary">
                            {t(
                                view.subscription
                                    ? "explorer.rewardList.planNote"
                                    : purchaseSpec.note(purchase),
                                { name: merchantName }
                            )}
                        </Text>
                    </PanelBody>
                </Disclosure>
            )}
            {share && shareColumns.length > 0 && (
                <Disclosure
                    label={t("explorer.rewardList.share")}
                    value={
                        <RowValue {...rewardIcon}>
                            {planAmount(t, share.amount, share)}
                        </RowValue>
                    }
                >
                    <PanelBody>
                        {endDate.map((fact) => (
                            <PanelFact key={fact.kind} {...fact} />
                        ))}
                        {view.subscription ? (
                            <PlanRewardTable
                                stepsLabel={t(
                                    "explorer.rewardTable.friendSubscription"
                                )}
                                subscription={view.subscription}
                                columns={planShareColumns(shareColumns)}
                            />
                        ) : (
                            <RewardTable
                                rangeLabel={t(
                                    "explorer.rewardTable.friendBasket"
                                )}
                                columns={shareColumns}
                                minPurchase={minPurchase}
                            />
                        )}
                        <Text variant="caption" color="secondary">
                            {t(
                                view.subscription
                                    ? "explorer.rewardList.sharePlanNote"
                                    : "explorer.rewardList.shareNote"
                            )}
                        </Text>
                    </PanelBody>
                </Disclosure>
            )}
            {facts
                .filter((fact) => fact.kind !== "endDate")
                .map((fact) => (
                    <FactRow key={fact.kind} {...fact} />
                ))}
        </InfoCard>
    );
}

function PanelBody({ children }: { children: ReactNode }) {
    return (
        <Box
            display="flex"
            flexDirection="column"
            gap="s"
            paddingTop="xs"
            paddingBottom="s"
            paddingX="m"
        >
            {children}
        </Box>
    );
}

function PanelFact({ kind, label, value }: InfoRowModel) {
    return (
        <Spread space="s">
            <Text variant="bodySmall" weight="medium" color="secondary">
                {label}
            </Text>
            {value && <RowValue {...factIcon[kind]}>{value}</RowValue>}
        </Spread>
    );
}

function FactRow({ kind, label, value }: InfoRowModel) {
    return (
        <InfoRow
            labelVariant="bodySmall"
            labelColor="secondary"
            label={label}
            action={value && <RowValue {...factIcon[kind]}>{value}</RowValue>}
        />
    );
}

function RowValue({
    icon: Icon,
    size,
    children,
}: {
    icon?: IconComponent;
    size?: number;
    children: ReactNode;
}) {
    return (
        <Text
            as="span"
            variant="bodySmall"
            weight="medium"
            className={styles.value}
        >
            <Inline as="span" space="xxs" alignY="center" wrap={false}>
                {Icon && <Icon width={size} height={size} aria-hidden />}
                {children}
            </Inline>
        </Text>
    );
}
