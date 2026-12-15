import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@frak-labs/design-system/components/Table";
import { fixtures } from "#.storybook/fixtures";
import preview from "#.storybook/preview";

type Invoice = { id: string; customer: string; amount: string };

const invoices: Invoice[] = [
    { id: "INV-001", customer: "Acme Store", amount: "€128.00" },
    { id: "INV-002", customer: "Globex", amount: "€12.50" },
];

const worstInvoices: Invoice[] = [
    {
        id: fixtures.singleChar,
        customer: fixtures.unbreakableEmail,
        amount: fixtures.hugeNumber,
    },
    {
        id: fixtures.hugeNumber,
        customer: fixtures.longSentence,
        amount: fixtures.singleChar,
    },
    { id: "INV-003", customer: fixtures.nonLatin, amount: fixtures.empty },
];

function InvoiceTable({
    rows,
    hug,
    empty,
}: {
    rows: Invoice[];
    hug?: boolean;
    empty?: string;
}) {
    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead hug={hug}>Invoice</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead align="right" hug={hug}>
                        Amount
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((row) => (
                    <TableRow key={row.id}>
                        <TableCell hug={hug}>{row.id}</TableCell>
                        <TableCell>{row.customer}</TableCell>
                        <TableCell align="right" hug={hug}>
                            {row.amount}
                        </TableCell>
                    </TableRow>
                ))}
                {empty !== undefined && (
                    <TableRow>
                        <TableCell colSpan={3} align="center" muted>
                            {empty}
                        </TableCell>
                    </TableRow>
                )}
            </TableBody>
        </Table>
    );
}

type Tier = { range: string; you: string; friend: string };

const tiers: Tier[] = [
    { range: "Less than €50", you: "€8", friend: "€2" },
    { range: "€50 and more", you: "€18", friend: "€5" },
];

const worstTiers: Tier[] = [
    { range: fixtures.longSentence, you: fixtures.hugeNumber, friend: "€2" },
    {
        range: fixtures.nonLatin,
        you: fixtures.singleChar,
        friend: fixtures.empty,
    },
];

function TierTable({ rows }: { rows: Tier[] }) {
    return (
        <Table variant="plain">
            <TableHeader>
                <TableRow>
                    <TableHead>Friend's basket</TableHead>
                    <TableHead align="right" hug>
                        You
                    </TableHead>
                    <TableHead align="right" hug>
                        Your friend
                    </TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {rows.map((row) => (
                    <TableRow key={row.range}>
                        <TableHead scope="row">{row.range}</TableHead>
                        <TableCell align="right" hug>
                            {row.you}
                        </TableCell>
                        <TableCell align="right" hug muted>
                            {row.friend}
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

const meta = preview.meta({
    title: "Data/Table",
    component: Table,
    subcomponents: { TableHeader, TableBody, TableRow, TableHead, TableCell },
    parameters: { layout: "padded" },
});

export const Default = meta.story({
    render: () => <InvoiceTable rows={invoices} />,
});

export const HuggingColumns = meta.story({
    render: () => <InvoiceTable rows={invoices} hug />,
});

export const MutedEmptyRow = meta.story({
    render: () => <InvoiceTable rows={[]} empty="No invoices yet" />,
});

export const LongCells = meta.story({
    render: () => <InvoiceTable rows={worstInvoices} />,
});

export const LongCellsHuggingColumns = meta.story({
    render: () => <InvoiceTable rows={worstInvoices} hug />,
});

export const Plain = meta.story({
    render: () => <TierTable rows={tiers} />,
});

export const PlainLongCells = meta.story({
    render: () => <TierTable rows={worstTiers} />,
});

export const LongEmptyMessage = meta.story({
    render: () => <InvoiceTable rows={[]} empty={fixtures.longSentence} />,
});
