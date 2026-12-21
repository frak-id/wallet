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
import * as styles from "./index.css";

export type ExplorerDetailFooterProps = {
    /** Share, or copy where sharing is unavailable. */
    onShare: () => void;
    copied: boolean;
    onCopy: () => void;
    /** The merchant's site, where the user's cashback is waiting. */
    shop?: ShopAction;
};

type ShopAction = { href: string; label: string; onOpen: () => void };

const hasCopyButton = () => !ua.isMobile;

/** How many buttons {@link WebFooter} stacks, so the body can clear them. */
export function webFooterButtonCount(hasShop: boolean): 1 | 2 | 3 {
    const copy = hasCopyButton();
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
    onShare,
}: ExplorerDetailFooterProps) {
    const { t } = useTranslation();
    return (
        <DetailSheetFooter className={styles.floatingFooter}>
            {shop && <ShopLink {...shop} />}
            <ShareButton
                onShare={onShare}
                variant={shop ? "secondary" : "primary"}
            />
            {hasCopyButton() && (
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
    onShare,
    variant,
}: {
    onShare: () => void;
    variant: "primary" | "secondary";
}) {
    const { t } = useTranslation();
    return (
        <Button
            variant={variant}
            width="full"
            onClick={onShare}
            size="large"
            fontSize="s"
        >
            {t("explorer.detail.shareAndEarn")}
            <CoinsIcon width={16} height={16} />
        </Button>
    );
}

function NativeFooter({ onShare, shop }: ExplorerDetailFooterProps) {
    const { t } = useTranslation();
    const visible = useDetailSheetChromeVisible("bottom");

    useNativeBottomAction({
        title: shop?.label ?? t("explorer.detail.shareAndEarn"),
        icon: shop ? "arrow.up.right" : "glass-coins",
        visible,
        // UIKit only learns of a disable one round trip later: a fast double tap
        // or a tap during the slide-out still arrives here.
        onPress: () => {
            if (!visible) return;
            if (shop) {
                shop.onOpen();
                void openExternalUrl(shop.href);
            } else {
                onShare();
            }
        },
    });

    return null;
}
