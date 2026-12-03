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
import { resolveLang } from "@/i18n/config";
import type { Tutorial } from "../../tutorials";
import { TutorialPlayer } from "../TutorialPlayer";
import * as styles from "./tutorialGallery.css";

type Item = Tutorial & {
    src: string;
    thumb: number;
    title: string;
    description: string;
};

function formatDuration(seconds: number) {
    const total = Math.round(seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function TutorialCard({
    item,
    onOpen,
}: {
    item: Item;
    onOpen: (opener: HTMLButtonElement) => void;
}) {
    const { t } = useTranslation();
    const [duration, setDuration] = useState<number>();
    return (
        <button
            type="button"
            className={`${card({ padding: "compact", interactive: true })} ${styles.card}`}
            onClick={(e) => onOpen(e.currentTarget)}
            aria-label={t("tutorial.watch", { title: item.title })}
        >
            <span className={styles.thumb}>
                <video
                    muted
                    playsInline
                    preload="metadata"
                    width={1280}
                    height={800}
                    src={`${item.src}#t=${item.thumb}`}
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
                    {item.title}
                </Text>
                <Text as="span" color="secondary">
                    {item.description}
                </Text>
            </Stack>
        </button>
    );
}

export function TutorialGallery({
    tutorials,
}: {
    tutorials: readonly Tutorial[];
}) {
    const { t, i18n } = useTranslation();
    // Not resolvedLanguage: it settles on "fr" before the lazy EN bundle lands.
    const lang = resolveLang(i18n.language);
    const items: Item[] = tutorials.map((tutorial) => ({
        ...tutorial,
        src: tutorial.video[lang],
        thumb: tutorial.thumbAt[lang],
        title: t(`tutorial.${tutorial.id}.title`),
        description: t(`tutorial.${tutorial.id}.description`),
    }));
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState<Item>();
    const opener = useRef<HTMLButtonElement>(null);

    return (
        <>
            <Tiles
                columns={{ mobile: 1, tablet: 2 }}
                space="l"
                className={styles.grid}
            >
                {items.map((item) => (
                    <TutorialCard
                        key={item.id}
                        item={item}
                        onOpen={(button) => {
                            opener.current = button;
                            setSelected(item);
                            setOpen(true);
                        }}
                    />
                ))}
            </Tiles>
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
                            <TutorialPlayer
                                src={selected.src}
                                title={selected.title}
                                framed={selected.framed}
                                autoPlay
                            />
                        </Stack>
                    </DialogContent>
                )}
            </Dialog>
        </>
    );
}
