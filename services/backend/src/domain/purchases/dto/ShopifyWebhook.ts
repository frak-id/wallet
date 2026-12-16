export type ShopifyOrderUpdateWebhookDto = Readonly<{
    id: number;
    total_price: string;
    currency: string; // ISO 4217
    financial_status: OrderFinancialStatus;
    test?: boolean;
    created_at: string;
    updated_at?: string;
    source_name?: string | null;
    // Comma-separated, e.g. "Subscription, Subscription Recurring Order".
    tags?: string | null;
    // Null for POS sales, orders created through the API, or a removed customer.
    customer: {
        id: number;
    } | null;
    token: string;
    checkout_token?: string;
    // When true, `line_items[].price` already carries tax.
    taxes_included?: boolean;
    line_items: {
        product_id: number;
        quantity: number;
        price: string; // Unit price, before discounts
        name: string;
        title: string;
        sku?: string;
        discount_allocations?: { amount: string }[];
        tax_lines?: { price: string }[];
        selling_plan_id?: number | null;
        selling_plan_allocation?: unknown;
    }[];
    note_attributes?: { name: string; value: string }[];
}>;

/** The order's note attributes that have a name: any other shape Shopify sends reads as none. */
export function shopifyNoteAttributes(
    order: Pick<ShopifyOrderUpdateWebhookDto, "note_attributes">
): { name: string; value: unknown }[] {
    const attributes: unknown = order.note_attributes;
    if (!Array.isArray(attributes)) return [];
    return attributes.filter(
        (attribute): attribute is { name: string; value: unknown } =>
            typeof attribute?.name === "string"
    );
}

export type OrderFinancialStatus =
    | "authorized"
    | "pending"
    | "paid"
    | "partially_paid"
    | "refunded"
    | "voided"
    | "partially_refunded"
    | "unpaid"
    | (string & {});
