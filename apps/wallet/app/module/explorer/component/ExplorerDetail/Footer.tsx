import { Button, button } from "@frak-labs/design-system/components/Button";
import { DetailSheetFooter } from "@frak-labs/design-system/components/DetailSheet";
import {
    CheckIcon,
    CoinsIcon,
    CopyIcon,
    ExternalLinkIcon,
} from "@frak-labs/design-system/icons";
import { ExternalLink, openExternalUrl, ua } from "@frak-labs/wallet-shared";
import { useTranslation } from "react-i18next";
import { useNativeBottomAction } from "@/module/native-glass/hook/useNativeBottomAction";
import { useNativeDetailChrome } from "@/module/native-glass/hook/useNativeDetailChrome";
import { useDetailSheetChromeVisible } from "@/module/native-glass/hook/useOverlayOpen";
import { AffiliateLinkCreateError } from "./AffiliateLinkCreateError";
import * as styles from "./index.css";

type ShareActionProps = {
    /** Step 1: the per-user tracking link still has to be minted. */
    needsLink: boolean;
    creating: boolean;
    createDisabled: boolean;
    createError: boolean;
    onCreate: () => void;
    /** Step 2: share (or copy where sharing is unavailable) the ready link. */
    onShare: () => void;
};

export type ExplorerDetailFooterProps = ShareActionProps & {
    copied: boolean;
    onCopy: () => void;
    /** The merchant's site, where the user's cashback is waiting. */
    shop?: ShopAction;
};

type ShopAction = { href: string; label: string; onOpen: () => void };

const hasCopyButton = (needsLink: boolean) => !ua.isMobile && !needsLink;

/** How many buttons {@link WebFooter} stacks, so the body can clear them. */
export function webFooterButtonCount(
    hasShop: boolean,
    needsLink: boolean
): 1 | 2 | 3 {
    const copy = hasCopyButton(needsLink);
    if (hasShop && copy) return 3;
    return hasShop || copy ? 2 : 1;
}

/**
 * Explorer detail's bottom actions: "buy" above "share and earn" when there is a
 * shop. A native prominent glass button on iOS 26 (the buy one when there is a
 * shop), the floating frosted web footer elsewhere.
 */
export function ExplorerDetailFooter(props: ExplorerDetailFooterProps) {
    const native = useNativeDetailChrome();
    return native ? <NativeFooter {...props} /> : <WebFooter {...props} />;
}

function WebFooter({
    copied,
    onCopy,
    shop,
    ...share
}: ExplorerDetailFooterProps) {
    const { t } = useTranslation();
    return (
        <DetailSheetFooter className={styles.floatingFooter}>
            {shop && <ShopLink {...shop} />}
            <ShareButton {...share} variant={shop ? "secondary" : "primary"} />
            {hasCopyButton(share.needsLink) && (
                <Button
                    variant="ghost"
                    width="full"
                    onClick={onCopy}
                    size="large"
                    fontSize="s"
                >
                    {copied ? (
                        <CheckIcon width={16} height={16} />
                    ) : (
                        <CopyIcon width={16} height={16} />
                    )}
                    {t(copied ? "sharing.btn.copySuccess" : "sharing.btn.copy")}
                </Button>
            )}
        </DetailSheetFooter>
    );
}

function ShopLink({ href, label, onOpen }: ShopAction) {
    return (
        <ExternalLink
            href={href}
            onClick={onOpen}
            className={button({
                variant: "primary",
                width: "full",
                size: "large",
                fontSize: "s",
            })}
        >
            {label}
            <ExternalLinkIcon width={16} height={16} />
        </ExternalLink>
    );
}

function ShareButton({
    needsLink,
    creating,
    createDisabled,
    createError,
    onCreate,
    onShare,
    variant,
}: ShareActionProps & { variant: "primary" | "secondary" }) {
    const { t } = useTranslation();
    return (
        <>
            <Button
                variant={variant}
                width="full"
                onClick={needsLink ? onCreate : onShare}
                disabled={needsLink && createDisabled}
                size="large"
                fontSize="s"
            >
                {t(primaryLabelKey(needsLink, creating))}
                <CoinsIcon width={16} height={16} />
            </Button>
            <AffiliateLinkCreateError
                show={createError}
                message={t("explorer.detail.createShareLinkError")}
            />
        </>
    );
}

function NativeFooter({
    needsLink,
    creating,
    createDisabled,
    createError,
    onCreate,
    onShare,
    shop,
}: ExplorerDetailFooterProps) {
    const { t } = useTranslation();
    const visible = useDetailSheetChromeVisible("bottom");

    useNativeBottomAction({
        title: shop?.label ?? t(primaryLabelKey(needsLink, creating)),
        icon: shop ? "arrow.up.right" : "glass-coins",
        enabled: shop ? true : !(needsLink && createDisabled),
        loading: !shop && needsLink && creating,
        visible,
        // UIKit only learns of a disable one round trip later: a fast double tap
        // or a tap during the slide-out still arrives here.
        onPress: () => {
            if (!visible) return;
            if (shop) {
                shop.onOpen();
                void openExternalUrl(shop.href);
            } else if (!needsLink) onShare();
            else if (!createDisabled) onCreate();
        },
    });

    // The native button floats above the webview; only the error stays web.
    if (!createError) return null;
    return (
        <div className={styles.nativeFooterError}>
            <AffiliateLinkCreateError
                show={true}
                message={t("explorer.detail.createShareLinkError")}
            />
        </div>
    );
}

function primaryLabelKey(needsLink: boolean, creating: boolean) {
    if (!needsLink) return "explorer.detail.shareAndEarn" as const;
    return creating
        ? ("explorer.detail.creatingShareLink" as const)
        : ("explorer.detail.createShareLink" as const);
}
