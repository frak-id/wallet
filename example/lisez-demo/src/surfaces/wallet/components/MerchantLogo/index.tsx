import type { RecipeVariants } from "@vanilla-extract/recipes";
import { LisezLogo } from "@/art";
import * as styles from "./merchantLogo.css";

type MerchantLogoSize = NonNullable<
    RecipeVariants<typeof styles.merchantLogo>
>["size"];

/** lisez.com's monogram in the wallet's logo slot (history rows, headers). */
export function MerchantLogo({ size }: { size?: MerchantLogoSize }) {
    return (
        <span className={styles.merchantLogo({ size })}>
            <LisezLogo variant="monogram" />
        </span>
    );
}
