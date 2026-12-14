import { Box } from "@frak-labs/design-system/components/Box";
import * as styles from "../index.css";
import welcomeLogos from "../welcome_logos.webp";
import { SlideText } from "./SlideText";

type FrakBonusSlideProps = {
    title: string;
    description: string;
};

export function FrakBonusSlide({ title, description }: FrakBonusSlideProps) {
    return (
        <Box className={styles.layoutRow}>
            <Box className={styles.contentArea}>
                <SlideText title={title}>
                    <span className={styles.slideBody}>{description}</span>
                </SlideText>
            </Box>
            <Box className={styles.logosSection}>
                <img src={welcomeLogos} alt="" className={styles.logosImage} />
            </Box>
        </Box>
    );
}
