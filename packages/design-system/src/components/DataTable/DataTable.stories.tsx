import { Badge } from "@frak-labs/design-system/components/Badge";
import {
    createDataTableColumnHelper,
    DataTable,
} from "@frak-labs/design-system/components/DataTable";
import type { ComponentProps } from "react";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

type Campaign = {
    name: string;
    status: "live" | "paused";
    rewards: number;
};

const campaigns: Campaign[] = [
    { name: "Spring referral", status: "live", rewards: 128 },
    { name: "Newsletter boost", status: "paused", rewards: 12 },
    { name: "Loyalty week", status: "live", rewards: 3045 },
];

const column = createDataTableColumnHelper<Campaign>();

const columns = column.columns([
    column.accessor("name", { header: "Campaign" }),
    column.accessor("status", {
        header: "Status",
        size: 96,
        cell: ({ getValue }) => (
            <Badge
                size="small"
                variant={getValue() === "live" ? "success" : "neutral"}
            >
                {getValue()}
            </Badge>
        ),
    }),
    column.accessor("rewards", {
        header: "Rewards",
        size: 96,
        meta: { align: "right" },
    }),
]);

type Extra = Partial<ComponentProps<typeof DataTable<Campaign>>>;

function Campaigns({ data = campaigns, ...extra }: Extra) {
    return (
        <DataTable<Campaign>
            data={data}
            columns={columns}
            emptyMessage="No campaigns"
            {...extra}
        />
    );
}

const meta = preview.meta({
    title: "Data/DataTable",
    component: DataTable,
    parameters: { layout: "padded" },
});

export const Default = meta.story({ render: () => <Campaigns /> });

export const ClickableRows = meta.story({
    render: () => <Campaigns onRowClick={() => {}} />,
});

export const SortedByRewards = meta.story({
    render: () => (
        <Campaigns enableSorting sorting={[{ id: "rewards", desc: true }]} />
    ),
});

export const Empty = meta.story({
    render: () => <Campaigns data={[]} emptyMessage="No campaigns yet" />,
});

export const EmptyWithPlaceholder = meta.story({
    render: () => (
        <Campaigns
            data={[]}
            emptyMessage="No campaigns yet"
            emptyPlaceholder="–"
        />
    ),
});

const worst: Campaign[] = [
    { name: fixtures.unbreakableEmail, status: "live", rewards: 1 },
    { name: fixtures.longSentence, status: "paused", rewards: 0 },
    { name: fixtures.nonLatin, status: "live", rewards: 9_999_999 },
];

export const LongCells = meta.story({
    render: () => <Campaigns data={worst} />,
});

export const LongCellsFixedLayout = meta.story({
    render: () => <Campaigns data={worst} fixedLayout />,
});

export const LongEmptyMessage = meta.story({
    render: () => <Campaigns data={[]} emptyMessage={fixtures.longSentence} />,
});
