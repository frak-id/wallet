import { Text } from "@frak-labs/design-system/components/Text";
import { Link, useLocation } from "@tanstack/react-router";
import type { TFunction } from "i18next";
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { useOptionalActiveMerchantId } from "@/module/common/hook/useActiveMerchantId";
import { pageNav } from "@/module/common/i18n/pageLabel";
import {
    breadcrumb,
    breadcrumbCurrent,
    breadcrumbLink,
    breadcrumbSeparator,
} from "./header.css";

/**
 * Maps a route segment to its translated label. Falls back to a
 * capitalised version of the segment for dynamic segments (IDs, etc.).
 */
function labelFor(segment: string, t: TFunction): string {
    switch (segment) {
        case "dashboard":
            return pageNav(t, "dashboard");
        case "campaigns":
            return pageNav(t, "campaigns");
        case "list":
            return pageNav(t, "campaignsList");
        case "members":
            return pageNav(t, "members");
        case "push":
            return pageNav(t, "push");
        case "create":
            return pageNav(t, "pushCreate");
        case "settings":
            return pageNav(t, "settings");
        case "billing":
            return pageNav(t, "billing");
        case "merchant":
            return pageNav(t, "merchant");
        case "funding":
            return pageNav(t, "funding");
        case "setup-status":
            return pageNav(t, "setupStatus");
        case "affiliate-report":
            return pageNav(t, "campaignsAffiliateReport");
        case "internal":
            return pageNav(t, "internal");
        case "game":
            return pageNav(t, "internalGame");
        case "bank":
            return pageNav(t, "internalBank");
        case "cashback":
            return pageNav(t, "internalCashback");
        case "promotions":
            return pageNav(t, "internalPromotions");
        case "sdk-activity":
            return pageNav(t, "internalSdkActivity");
        case "lookup":
            return pageNav(t, "internalLookup");
        case "setup-code":
            return pageNav(t, "internalSetupCode");
        default:
            return segment.charAt(0).toUpperCase() + segment.slice(1);
    }
}

export function HeaderBreadcrumb() {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const merchantId = useOptionalActiveMerchantId();

    const rawSegments = pathname.split("/").filter(Boolean);

    // Strip the `/m/$merchantId` prefix — it isn't a navigable crumb.
    const segments = (() => {
        if (merchantId && rawSegments[0] === "m") {
            return rawSegments.slice(2);
        }
        return rawSegments;
    })();

    if (segments.length === 0) return null;

    return (
        <nav
            aria-label={t("shell.header.breadcrumbLabel")}
            className={breadcrumb}
        >
            {segments.map((segment, index) => {
                const isLast = index === segments.length - 1;
                const tail = segments.slice(0, index + 1).join("/");
                const href = merchantId
                    ? `/m/${merchantId}/${tail}`
                    : `/${tail}`;
                return (
                    <Fragment key={href}>
                        {index > 0 && (
                            <span
                                aria-hidden="true"
                                className={breadcrumbSeparator}
                            >
                                /
                            </span>
                        )}
                        {isLast ? (
                            <Text
                                as="span"
                                variant="caption"
                                className={breadcrumbCurrent}
                            >
                                {labelFor(segment, t)}
                            </Text>
                        ) : (
                            <Link to={href} className={breadcrumbLink}>
                                <Text as="span" variant="caption">
                                    {labelFor(segment, t)}
                                </Text>
                            </Link>
                        )}
                    </Fragment>
                );
            })}
        </nav>
    );
}
