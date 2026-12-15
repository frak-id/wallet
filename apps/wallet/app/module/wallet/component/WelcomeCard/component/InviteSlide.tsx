import { Box } from "@frak-labs/design-system/components/Box";
import * as styles from "../index.css";
import inviteImage from "../invite_friends.webp";
import { CheckItem } from "./CheckItem";
import { SlideText } from "./SlideText";

type InviteSlideProps = {
    items: string[];
    title: string;
};

export function InviteSlide({ items, title }: InviteSlideProps) {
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
                <img src={inviteImage} alt="" className={styles.logosImage} />
            </Box>
        </Box>
    );
}
