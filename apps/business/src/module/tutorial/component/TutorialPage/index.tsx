import { card } from "@frak-labs/design-system/components/Card";
import {
    Dialog,
    DialogContent,
    DialogTitle,
} from "@frak-labs/design-system/components/Dialog";
import { Stack } from "@frak-labs/design-system/components/Stack";
import { Text } from "@frak-labs/design-system/components/Text";
import { Tiles } from "@frak-labs/design-system/components/Tiles";
import { PlayIcon } from "@frak-labs/design-system/icons";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fallbackLng, type SupportedLang } from "@/i18n/config";
import { LinkButton } from "@/module/common/component/LinkButton";
import logo from "@/module/login/component/Login/logo-frak.svg";
import { tutorials } from "../../tutorials";
import * as styles from "./tutorialPage.css";

type Tutorial = { id: string; src: string; title: string; description: string };

function formatDuration(seconds: number) {
    const total = Math.round(seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function TutorialCard({
    tutorial,
    onOpen,
}: {
    tutorial: Tutorial;
    onOpen: (opener: HTMLButtonElement) => void;
}) {
    const { t } = useTranslation();
    const [duration, setDuration] = useState<number>();
    return (
        <button
            type="button"
            className={`${card({ padding: "compact", interactive: true })} ${styles.card}`}
            onClick={(e) => onOpen(e.currentTarget)}
            aria-label={t("tutorial.watch", { title: tutorial.title })}
        >
            <span className={styles.thumb}>
                <video
                    muted
                    playsInline
                    preload="metadata"
                    width={1280}
                    height={800}
                    src={`${tutorial.src}#t=6`}
                    tabIndex={-1}
                    aria-hidden="true"
                    onLoadedMetadata={(e) =>
                        setDuration(e.currentTarget.duration)
                    }
                    className={styles.thumbVideo}
                />
                <span className={styles.playBadge} aria-hidden="true">
                    <PlayIcon width={20} height={20} />
                </span>
                {duration !== undefined && (
                    <span className={styles.durationBadge}>
                        {formatDuration(duration)}
                    </span>
                )}
            </span>
            <Stack space="xxs" className={styles.cardText}>
                <Text as="span" variant="heading4" color="primary">
                    {tutorial.title}
                </Text>
                <Text as="span" color="secondary">
                    {tutorial.description}
                </Text>
            </Stack>
        </button>
    );
}

export function TutorialPage() {
    const { t, i18n } = useTranslation();
    // Not resolvedLanguage: it settles on "fr" before the lazy EN bundle lands.
    const lang: SupportedLang = i18n.language?.startsWith("en")
        ? "en"
        : fallbackLng;
    const items: Tutorial[] = tutorials.map(({ id, video }) => ({
        id,
        src: video[lang],
        title: t(`tutorial.${id}.title`),
        description: t(`tutorial.${id}.description`),
    }));
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState<Tutorial>();
    const opener = useRef<HTMLButtonElement>(null);

    return (
        <main className={styles.page}>
            <Stack space="xxl" align="center" className={styles.content}>
                <Stack space="m" align="center">
                    <a href="https://frak.id" target="_blank" rel="noreferrer">
                        <img
                            src={logo}
                            alt={t("auth.login.frakLabsLogoAlt")}
                            width={105}
                            height={40}
                            className={styles.logo}
                        />
                    </a>
                    <Text as="h1" variant="heading1" color="primary">
                        {t("tutorial.title")}
                    </Text>
                    <Text as="p" color="secondary">
                        {t("tutorial.intro")}
                    </Text>
                </Stack>
                <Tiles
                    columns={{ mobile: 1, tablet: 2 }}
                    space="l"
                    className={styles.grid}
                >
                    {items.map((tutorial) => (
                        <TutorialCard
                            key={tutorial.id}
                            tutorial={tutorial}
                            onOpen={(button) => {
                                opener.current = button;
                                setSelected(tutorial);
                                setOpen(true);
                            }}
                        />
                    ))}
                </Tiles>
                <LinkButton to="/" variant="primary" size="large">
                    {t("tutorial.cta")}
                </LinkButton>
            </Stack>
            <Dialog open={open} onOpenChange={setOpen}>
                {selected && (
                    <DialogContent
                        className={styles.lightbox}
                        aria-describedby={undefined}
                        // Radix only refocuses a DialogTrigger, and one dialog serves every card.
                        onCloseAutoFocus={(e) => {
                            e.preventDefault();
                            opener.current?.focus();
                        }}
                    >
                        <Stack space="m">
                            <DialogTitle>{selected.title}</DialogTitle>
                            {/* biome-ignore lint/a11y/useMediaCaption: silent screen recordings, no audio track to caption */}
                            <video
                                controls
                                autoPlay
                                playsInline
                                width={1280}
                                height={800}
                                src={selected.src}
                                aria-label={t("tutorial.videoLabel", {
                                    title: selected.title,
                                })}
                                className={styles.video}
                            />
                        </Stack>
                    </DialogContent>
                )}
            </Dialog>
        </main>
    );
}
