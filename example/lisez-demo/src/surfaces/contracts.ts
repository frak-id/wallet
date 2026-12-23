import type { BookId } from "@/data/books";
import type { PersonaId } from "@/data/personas";

/*
 * Props of every screen the story engine (`src/core/steps.tsx`) mounts.
 * Each surface owns its implementation; the shapes here are the seam between
 * them, so they only change together with `steps.tsx`.
 */

// lisez.com, rendered inside a browser chrome.
export type StoreHomeProps = Record<string, never>;
type BookPageVariant =
    /** Camille browsing: the Frak share button offers the referrer reward. */
    | "share"
    /** Camille back from Instagram: the link is out, Frak invites her to follow her earnings. */
    | "shared"
    /** Inès through Camille's link: Frak referral banner, one-tap Apple Pay buy. */
    | "referred";
export type BookPageProps = {
    bookId: BookId;
    variant: BookPageVariant;
};
export type CheckoutPageProps = {
    persona: PersonaId;
    /** Opens the Apple Pay sheet on mount instead of showing the full form first. */
    express: boolean;
};
/** Inès after buying through the link: the Frak post-purchase card with her reward. */
export type ThankYouPageProps = { persona: PersonaId };

// Frak sharing page (wallet.frak.id/sharing), iOS share sheet, Instagram.
export type FrakSharingPageProps = {
    /** Rendered as a static backdrop under another sheet: no interaction, no entrance animation. */
    inert?: boolean;
};
export type ShareSheetProps = Record<string, never>;
export type StoryComposerProps = Record<string, never>;
export type InstagramFeedProps = Record<string, never>;
export type StoryViewerProps = Record<string, never>;

// Frak wallet: install page, app onboarding, wallet home, explorer.
export type InstallPageProps = { persona: PersonaId };
export type OnboardingProps = Record<string, never>;
export type PasskeyCreationProps = { persona: PersonaId };
export type ExpressClaimProps = { persona: PersonaId };
export type WalletPhase =
    /** Camille once Inès has bought: her reward is hers to collect, then the explorer beckons. */
    | "referrer-earned"
    /** Inès after her purchase: her reward to collect. */
    | "referee-earned";
export type WalletHomeProps = {
    persona: PersonaId;
    phase: WalletPhase;
    /** Drawn in the finale: reward already collected, no celebration, no modals. */
    embedded?: boolean;
};
/** Explorer tab: the lisez.com "Livres" super card above regular merchant cards. */
export type ExplorerHomeProps = Record<string, never>;
/** The books sub-explorer: every lisez.com book open to referral, two cards per row. */
export type BookExplorerProps = Record<string, never>;
/** One book's referral sheet over the sub-explorer: rewards, résumé, share. */
export type BookDetailProps = { bookId: BookId };
