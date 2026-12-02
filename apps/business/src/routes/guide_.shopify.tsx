import { createFileRoute } from "@tanstack/react-router";
import { ShopifyGuidePage } from "@/module/tutorial/component/ShopifyGuidePage";

export const Route = createFileRoute("/guide_/shopify")({
    component: ShopifyGuidePage,
});
