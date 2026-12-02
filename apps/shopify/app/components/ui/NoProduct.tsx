import type { loader as rootLoader } from "app/routes/app";
import { useRouteLoaderData } from "react-router";
import { ExternalLink } from "./ExternalLink";

/** The shop has no product yet: say why, and link to the admin's product list. */
export function NoProduct({
    text,
    linkText,
}: {
    text: string;
    linkText: string;
}) {
    const rootData = useRouteLoaderData<typeof rootLoader>("routes/app");

    return (
        <s-stack gap="small" alignItems="start">
            <s-text>{text}</s-text>
            <ExternalLink
                href={`https://${rootData?.shop?.myshopifyDomain}/admin/products`}
            >
                {linkText}
            </ExternalLink>
        </s-stack>
    );
}
