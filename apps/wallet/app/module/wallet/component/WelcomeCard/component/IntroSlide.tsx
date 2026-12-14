import { Box } from "@frak-labs/design-system/components/Box";
import * as styles from "../index.css";
import welcomeLogos from "../welcome_logos.webp";
import { CheckItem } from "./CheckItem";
import { SlideText } from "./SlideText";

type IntroSlideProps = {
    items: string[];
    title: string;
};

export function IntroSlide({ items, title }: IntroSlideProps) {
    return (
        <Box className={styles.layoutRow}>
            <Box className={styles.contentArea}>
                <SlideText title={title}>
                    {items.map((item) => (
                        <CheckItem key={item} text={item} />
                    ))}
                </SlideText>
            </Box>
            <Box className={styles.logosSection}>
                <img src={welcomeLogos} alt="" className={styles.logosImage} />
            </Box>
        </Box>
    );
}
