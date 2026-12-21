import type { ReactNode } from "react";
import * as styles from "./explorerHome.css";

/** The logo cutout is drawn for a 42px logo; larger logos scale it. */
const BASE_LOGO = 42;

/** The card logo sitting half on the hero, with the surface-coloured scoop around it (`LogoCutout`). */
export function LogoSlot({
    size,
    children,
}: {
    size: number;
    children: ReactNode;
}) {
    const scale = size / BASE_LOGO;
    return (
        <>
            <span
                className={styles.logoCutout}
                style={{
                    width: 59 * scale,
                    height: 47 * scale,
                    left: 16 - 8.7 * scale,
                    bottom: -13.5 * scale,
                }}
            >
                <svg
                    width="100%"
                    height="100%"
                    viewBox="0 0 59 47"
                    fill="none"
                    aria-hidden="true"
                >
                    <path
                        d="M29.47 0C42.26 0 52.62 10.37 52.62 23.15C52.62 23.18 52.62 23.2 52.62 23.23V27.36C52.62 30.85 55.45 33.68 58.94 33.68H51.57V33.68H50.09C46.26 41.18 38.47 46.31 29.47 46.31C20.47 46.31 12.68 41.18 8.84 33.68H8.42V33.68H0C3.49 33.68 6.32 30.85 6.32 27.36V23.23C6.32 23.2 6.31 23.18 6.31 23.15C6.31 10.37 16.68 0 29.47 0Z"
                        fill="currentColor"
                    />
                </svg>
            </span>
            <span
                className={styles.logo}
                style={{ width: size, height: size, bottom: -12 * scale }}
            >
                {children}
            </span>
        </>
    );
}
