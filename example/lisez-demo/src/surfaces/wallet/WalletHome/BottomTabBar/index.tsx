import {
    ExplorerIcon,
    ProfileIcon,
    WalletIcon,
} from "@frak-labs/design-system/icons";
import { useT } from "@/i18n";
import { walletMessages } from "../../messages";
import * as styles from "./bottomTabBar.css";

const tabs = [
    { key: "wallet", label: "wallet.tab.wallet", Icon: WalletIcon },
    { key: "explorer", label: "wallet.tab.explorer", Icon: ExplorerIcon },
    { key: "profile", label: "wallet.tab.profile", Icon: ProfileIcon },
] as const;

/** The wallet's frosted tab bar; only the Explorer tab can move the story on. */
export function BottomTabBar({
    active,
    onExplorer,
}: {
    active: "wallet" | "explorer";
    onExplorer?: () => void;
}) {
    const t = useT(walletMessages);
    return (
        <div className={styles.wrapper}>
            <span className={styles.progressiveBlur} aria-hidden="true" />
            <nav className={styles.pill}>
                {tabs.map(({ key, label, Icon }) => (
                    <button
                        type="button"
                        key={key}
                        className={styles.tab}
                        aria-current={key === active ? "page" : undefined}
                        onClick={key === "explorer" ? onExplorer : undefined}
                    >
                        <span className={styles.tabIcon}>
                            <Icon />
                        </span>
                        <span className={styles.tabLabel}>{t(label)}</span>
                    </button>
                ))}
                <span
                    className={styles.glider({ active })}
                    aria-hidden="true"
                />
            </nav>
        </div>
    );
}
