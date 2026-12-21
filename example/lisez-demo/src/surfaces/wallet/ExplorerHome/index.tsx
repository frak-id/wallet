import { GlassButton } from "@frak-labs/design-system/components/GlassButton";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { SortIcon } from "@frak-labs/design-system/icons";
import { useDemoNav } from "@/core/store";
import { useT } from "@/i18n";
import type { ExplorerHomeProps } from "@/surfaces/contracts";
import { walletMessages } from "../messages";
import { BottomTabBar } from "../WalletHome/BottomTabBar";
import * as screen from "../WalletHome/walletHome.css";
import { brands } from "./brands";
import * as styles from "./explorerHome.css";
import { MerchantCard } from "./MerchantCard";
import { BooksSuperCard } from "./SuperCard";

/** The Explorer tab: the lisez.com books super card above regular merchant cards. */
export function ExplorerHome(_props: ExplorerHomeProps) {
    const t = useT(walletMessages);
    const { next } = useDemoNav();
    return (
        <div className={screen.screen}>
            <div className={screen.scroller}>
                <Stack space="m">
                    <div className={styles.header}>
                        <Text
                            as="h1"
                            variant="heading1"
                            className={styles.title}
                        >
                            {t("explorer.pageTitle")}
                        </Text>
                        <GlassButton
                            as="button"
                            icon={<SortIcon width={22} height={22} />}
                            aria-label={t("explorer.sort")}
                        />
                    </div>
                    <BooksSuperCard onOpen={next} />
                    {brands.map((brand) => (
                        <MerchantCard key={brand.id} brand={brand} />
                    ))}
                </Stack>
            </div>
            <span className={screen.statusBarScrim} aria-hidden="true" />
            <BottomTabBar active="explorer" />
        </div>
    );
}
