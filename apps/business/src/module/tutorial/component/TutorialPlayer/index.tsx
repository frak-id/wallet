import { useTranslation } from "react-i18next";
import * as layout from "../../tutorial.css";

export function TutorialPlayer({
    src,
    title,
    framed,
    autoPlay = false,
}: {
    src: string;
    title: string;
    framed: boolean;
    autoPlay?: boolean;
}) {
    const { t } = useTranslation();
    const player = (
        // biome-ignore lint/a11y/useMediaCaption: silent screen recordings, no audio track to caption
        <video
            controls
            autoPlay={autoPlay}
            playsInline
            preload="metadata"
            width={1280}
            height={800}
            src={src}
            aria-label={t("tutorial.videoLabel", { title })}
            className={framed ? layout.bezelVideo : layout.video}
        />
    );
    return framed ? <div className={layout.bezel}>{player}</div> : player;
}
