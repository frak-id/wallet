import type { ReactNode } from "react";
import { books, explorerPickId, heroBookId } from "@/data/books";
import type { PersonaId } from "@/data/personas";
import { clock } from "@/data/rewards";
import { Finale } from "@/stage/Finale";
import { Launcher } from "@/stage/Launcher";
import { PersonaIntro } from "@/stage/PersonaIntro";
import {
    BookPage,
    CheckoutPage,
    StoreHome,
    ThankYouPage,
} from "@/surfaces/merchant";
import {
    FrakSharingPage,
    InstagramFeed,
    ShareSheet,
    StoryComposer,
    StoryViewer,
} from "@/surfaces/social";
import {
    BookDetail,
    BookExplorer,
    ExplorerHome,
    ExpressClaim,
    InstallPage,
    Onboarding,
    PasskeyCreation,
    WalletHome,
} from "@/surfaces/wallet";
import { STEP_IDS, type StepId } from "./stepIds";

export type Chrome =
    /** The demo's own screens: launcher, persona intros, finale. */
    | { kind: "stage" }
    /** Mobile Safari around a web page. */
    | { kind: "safari"; url: string }
    /** Instagram's in-app browser around a web page. */
    | { kind: "inAppBrowser"; url: string }
    /** A native app drawing edge to edge. */
    | { kind: "app"; app: "instagram" | "wallet" };

export type StepDef = {
    id: StepId;
    /** Whose phone this is; `null` on stage screens. */
    persona: PersonaId | null;
    chrome: Chrome;
    /** Status bar glyph colour: `dark` on light screens, `light` on dark ones. */
    statusBar: "dark" | "light";
    /** Status bar clock when it differs from the persona's evening (`clock[persona]`). */
    clock?: string;
    /** `instant` when the screen animates its own entrance (sheets over a backdrop). */
    enter?: "slide" | "fade" | "instant";
    /** Shows the "continue to the next scenario" prompt once the screen settles. */
    final?: boolean;
    render: () => ReactNode;
};

const STORE = "lisez.com";
const WALLET = "wallet.frak.id";
const HERO_URL = `${STORE}/livres/${books[heroBookId].slug}`;

const defs: { [K in StepId]: Omit<StepDef, "id"> } = {
    home: {
        persona: null,
        chrome: { kind: "stage" },
        statusBar: "light",
        render: () => <Launcher />,
    },
    "referrer.intro": {
        persona: "camille",
        chrome: { kind: "stage" },
        statusBar: "light",
        render: () => <PersonaIntro persona="camille" />,
    },
    "referrer.storeHome": {
        persona: "camille",
        chrome: { kind: "safari", url: STORE },
        statusBar: "dark",
        render: () => <StoreHome />,
    },
    "referrer.book": {
        persona: "camille",
        chrome: { kind: "safari", url: HERO_URL },
        statusBar: "dark",
        render: () => <BookPage bookId={heroBookId} variant="share" />,
    },
    "referrer.sharing": {
        persona: "camille",
        chrome: { kind: "safari", url: `${WALLET}/sharing` },
        statusBar: "dark",
        render: () => <FrakSharingPage />,
    },
    "referrer.shareSheet": {
        persona: "camille",
        chrome: { kind: "safari", url: `${WALLET}/sharing` },
        statusBar: "dark",
        enter: "instant",
        render: () => <ShareSheet />,
    },
    "referrer.storyComposer": {
        persona: "camille",
        chrome: { kind: "app", app: "instagram" },
        statusBar: "light",
        render: () => <StoryComposer />,
    },
    "referrer.bookShared": {
        persona: "camille",
        chrome: { kind: "safari", url: HERO_URL },
        statusBar: "dark",
        render: () => <BookPage bookId={heroBookId} variant="shared" />,
    },
    "referrer.install": {
        persona: "camille",
        chrome: { kind: "safari", url: `${WALLET}/install` },
        statusBar: "dark",
        render: () => <InstallPage persona="camille" />,
    },
    "referrer.onboarding": {
        persona: "camille",
        chrome: { kind: "app", app: "wallet" },
        statusBar: "dark",
        render: () => <Onboarding />,
    },
    "referrer.passkey": {
        persona: "camille",
        chrome: { kind: "app", app: "wallet" },
        statusBar: "dark",
        enter: "fade",
        render: () => <PasskeyCreation persona="camille" />,
    },
    // From here Inès has already bought through the story: Camille's reward is unlocked.
    "referrer.wallet": {
        persona: "camille",
        chrome: { kind: "app", app: "wallet" },
        statusBar: "dark",
        clock: clock.ines,
        enter: "fade",
        render: () => <WalletHome persona="camille" phase="referrer-earned" />,
    },
    "referrer.explorer": {
        persona: "camille",
        chrome: { kind: "app", app: "wallet" },
        statusBar: "dark",
        clock: clock.ines,
        enter: "fade",
        render: () => <ExplorerHome />,
    },
    "referrer.books": {
        persona: "camille",
        chrome: { kind: "app", app: "wallet" },
        statusBar: "dark",
        clock: clock.ines,
        render: () => <BookExplorer />,
    },
    "referrer.bookDetail": {
        persona: "camille",
        chrome: { kind: "app", app: "wallet" },
        statusBar: "dark",
        clock: clock.ines,
        enter: "instant",
        final: true,
        render: () => <BookDetail bookId={explorerPickId} />,
    },
    "referee.intro": {
        persona: "ines",
        chrome: { kind: "stage" },
        statusBar: "light",
        render: () => <PersonaIntro persona="ines" />,
    },
    "referee.feed": {
        persona: "ines",
        chrome: { kind: "app", app: "instagram" },
        statusBar: "dark",
        render: () => <InstagramFeed />,
    },
    "referee.story": {
        persona: "ines",
        chrome: { kind: "app", app: "instagram" },
        statusBar: "light",
        enter: "fade",
        render: () => <StoryViewer />,
    },
    "referee.landing": {
        persona: "ines",
        chrome: { kind: "inAppBrowser", url: HERO_URL },
        statusBar: "dark",
        render: () => <BookPage bookId={heroBookId} variant="referred" />,
    },
    "referee.checkout": {
        persona: "ines",
        chrome: { kind: "inAppBrowser", url: `${STORE}/commande` },
        statusBar: "dark",
        render: () => <CheckoutPage persona="ines" express={true} />,
    },
    "referee.thankYou": {
        persona: "ines",
        chrome: { kind: "inAppBrowser", url: `${STORE}/commande/confirmation` },
        statusBar: "dark",
        render: () => <ThankYouPage persona="ines" />,
    },
    "referee.claim": {
        persona: "ines",
        chrome: { kind: "safari", url: `${WALLET}/claim` },
        statusBar: "dark",
        render: () => <ExpressClaim persona="ines" />,
    },
    "referee.wallet": {
        persona: "ines",
        chrome: { kind: "safari", url: `${WALLET}/wallet` },
        statusBar: "dark",
        enter: "fade",
        final: true,
        render: () => <WalletHome persona="ines" phase="referee-earned" />,
    },
    finale: {
        persona: null,
        chrome: { kind: "stage" },
        statusBar: "light",
        render: () => <Finale />,
    },
};

export const steps = Object.fromEntries(
    STEP_IDS.map((id) => [id, { id, ...defs[id] }])
) as { [K in StepId]: StepDef };

/** Two consecutive steps sharing this key keep their chrome mounted. */
export function chromeKey(step: StepDef): string {
    switch (step.chrome.kind) {
        case "stage":
            return `stage:${step.id}`;
        case "app":
            return `app:${step.chrome.app}:${step.persona}`;
        default:
            return `${step.chrome.kind}:${step.persona}`;
    }
}
