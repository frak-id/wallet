import type { BookId } from "@/data/books";
import type { PersonaId } from "@/data/personas";

/*
 * The illustration kit every surface draws from. All art is inline SVG/CSS:
 * the demo runs offline and must not depend on photos it cannot ship.
 * Every component fills its parent box (width/height 100%) unless sized by a prop.
 */

export type BookCoverProps = {
    bookId: BookId;
    /**
     * `flat`: the front cover alone, 2:3 (grids, order lines, sharing page).
     * `standing`: the book with its spine and a soft shadow, as if propped up (heroes, story stickers).
     */
    variant?: "flat" | "standing";
    className?: string;
};

export type PersonaAvatarProps = {
    persona: PersonaId;
    /** Diameter in px. */
    size: number;
    /** Instagram ring: gradient for an unseen story, grey once seen. */
    ring?: "story" | "seen" | "none";
    className?: string;
};

export type LisezLogoProps = {
    tone?: "ink" | "paper";
    /** `wordmark` for headers, `monogram` for avatars, cards and favicons. */
    variant?: "wordmark" | "monogram";
    className?: string;
};

export type SceneId =
    /** lisez.com home hero, 4:5: the month's best-sellers stacked and fanned on a table. */
    | "storeHero"
    /** Camille's story photo, 9:16: the hero book held open on a café terrace at golden hour. */
    | "storyShot"
    /** lisez.com's own feed post, 1:1: a flat-lay of new releases with a coffee cup. */
    | "feedBrand"
    /** A friend's unrelated feed post, 4:5: Bordeaux's water mirror at sunset. */
    | "feedFriend";

export type SceneArtProps = {
    scene: SceneId;
    className?: string;
};
