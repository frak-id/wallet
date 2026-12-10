import { Inline } from "@frak-labs/design-system/components/Inline";
import { Text } from "@frak-labs/design-system/components/Text";
import { ChevronDownIcon } from "@frak-labs/design-system/icons";
import { type ReactNode, useId, useState } from "react";
import { infoCardStyles } from "@/module/common/component/InfoCard";
import * as styles from "./Disclosure.css";

type DisclosureProps = {
    label: string;
    value: ReactNode;
    children: ReactNode;
};

export function Disclosure({ label, value, children }: DisclosureProps) {
    const [open, setOpen] = useState(false);
    const panelId = useId();
    return (
        <>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen((current) => !current)}
                className={`${infoCardStyles.row} ${infoCardStyles.rowButton} ${styles.trigger}`}
            >
                <Text
                    as="span"
                    variant="bodySmall"
                    weight="medium"
                    color="secondary"
                >
                    {label}
                </Text>
                <Inline
                    as="span"
                    space="xs"
                    alignY="center"
                    wrap={false}
                    className={styles.trailing}
                >
                    {value}
                    <ChevronDownIcon
                        width={16}
                        height={16}
                        className={open ? styles.chevronOpen : styles.chevron}
                        aria-hidden
                    />
                </Inline>
            </button>
            <div
                id={panelId}
                className={styles.panel}
                data-open={open || undefined}
                inert={!open}
            >
                <div className={styles.panelInner}>{children}</div>
            </div>
        </>
    );
}
