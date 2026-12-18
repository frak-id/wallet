import { Notice } from "@frak-labs/design-system/components/Notice";
import { Trans } from "react-i18next";
import { SupportLink } from "@/module/common/component/SupportLink";

/** Shown while a Frak admin keeps the merchant out of the explorer. */
export function ExplorerHiddenNotice() {
    return (
        <Notice tone="warning" role="status">
            <Trans
                i18nKey="merchantEdit.explorer.hiddenByFrak"
                components={{ support: <SupportLink /> }}
            />
        </Notice>
    );
}
