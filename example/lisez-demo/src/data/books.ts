import type { Lang } from "@/i18n";

type Localized = Record<Lang, string>;

export type BookId =
    | "routeDuDiable"
    | "queLaMort"
    | "pensionItalie"
    | "commentTeDire"
    | "robeDeMariee"
    | "ombresDuMonde"
    | "aRetardement"
    | "pourRienAuMonde";

type BookGenre = "thriller" | "novel";
/** lisez.com's own format labels: "Grand format", "Poche". */
type BookFormat = "grandFormat" | "poche";

/** What the stylized typographic cover draws behind the title (the real covers are not shipped). */
export type CoverMotif =
    | "forest"
    | "shore"
    | "shutters"
    | "envelope"
    | "veil"
    | "dusk"
    | "clock"
    | "globe";

export type Book = {
    id: BookId;
    /** lisez.com URL: `/livres/{slug}/{ean}`. */
    slug: string;
    ean?: string;
    title: string;
    author: string;
    /** Publishing house, shown under the title on lisez.com. */
    imprint: string;
    genre: BookGenre;
    format: BookFormat;
    price: number;
    ebookPrice?: number;
    pages?: number;
    /** ISO date, shown as "Date de parution : JJ/MM/AAAA". */
    published: string;
    summary: Localized;
    /** Prize or selection badge, as lisez.com shows it under the date. */
    badge?: Localized;
    /** "N personnes ont réagi" counter on the book page. */
    reactions: number;
    /** What the referrer earns per purchase through her link. */
    referrerReward: number;
    /** What the referee gets back on her purchase: kept under 5 % of the price, the loi Lang ceiling on book discounts. */
    refereeReward: number;
    cover: { paper: string; ink: string; accent: string; motif: CoverMotif };
};

export const books: Record<BookId, Book> = {
    routeDuDiable: {
        id: "routeDuDiable",
        slug: "la-route-du-diable",
        ean: "9782265160170",
        title: "La Route du Diable",
        author: "Franck Thilliez",
        imprint: "Fleuve éditions",
        genre: "thriller",
        format: "grandFormat",
        price: 20.95,
        ebookPrice: 13.99,
        pages: 272,
        published: "2026-09-10",
        summary: {
            fr: "Taïga nord-américaine, été 2017. Abigaël prend enfin la Route du Diable, 666 km de bitume isolé où sa fille et son petit ami ont disparu un an plus tôt. Avec le père du garçon et deux influenceurs en quête de frissons, elle découvre que ce surnom ne doit rien à sa seule longueur.",
            en: "North American taiga, summer 2017. Abigaël finally drives the Route du Diable, 666 km of lonely asphalt where her daughter and the girl's boyfriend vanished a year earlier. With the boy's father and two thrill-seeking influencers, she learns the road's name owes nothing to its length alone.",
        },
        reactions: 1243,
        referrerReward: 2,
        refereeReward: 1,
        cover: {
            paper: "#d2302a",
            ink: "#ffffff",
            accent: "#14100f",
            motif: "forest",
        },
    },
    queLaMort: {
        id: "queLaMort",
        slug: "que-la-mort-nous-frole",
        ean: "9782258214460",
        title: "Que la mort nous frôle",
        author: "Michel Bussi",
        imprint: "Presses de la Cité",
        genre: "thriller",
        format: "grandFormat",
        price: 22.9,
        pages: 446,
        published: "2026-04-16",
        summary: {
            fr: "Près de Lausanne, la jeune psychiatre Jeanne rejoint le manoir des Amarantes, qui abrite depuis 1945 des pensionnaires marqués par la guerre. Quand les décès troublants et les phénomènes étranges se multiplient, une question s'impose : le passé peut-il encore tuer ?",
            en: "Near Lausanne, young psychiatrist Jeanne joins the Amarantes manor, home since 1945 to residents scarred by the war. As troubling deaths and strange events pile up, one question takes hold: can the past still kill?",
        },
        reactions: 986,
        referrerReward: 2,
        refereeReward: 1,
        cover: {
            paper: "#e9edf0",
            ink: "#14233a",
            accent: "#e0a526",
            motif: "shore",
        },
    },
    pensionItalie: {
        id: "pensionItalie",
        slug: "une-pension-en-italie",
        ean: "9782260056782",
        title: "Une pension en Italie",
        author: "Philippe Besson",
        imprint: "Julliard",
        genre: "novel",
        format: "grandFormat",
        price: 21,
        ebookPrice: 14.99,
        pages: 240,
        published: "2026-01-08",
        summary: {
            fr: "Toscane, milieu des années 1960 : un événement inattendu fait basculer les vacances d'une famille française, et le secret qui en naît durera des décennies. Bien plus tard, un écrivain, héritier de cette histoire, part en quête de la vérité.",
            en: "Tuscany, mid-1960s: an unexpected event upends a French family's summer holiday, and the secret it creates lasts for decades. Much later, a writer who inherited the story sets out to find the truth.",
        },
        badge: {
            fr: "Prix Relay des voyageurs 2026",
            en: "Prix Relay des voyageurs 2026",
        },
        reactions: 712,
        referrerReward: 2,
        refereeReward: 1,
        cover: {
            paper: "#f3e6cf",
            ink: "#2c4f6e",
            accent: "#c7643a",
            motif: "shutters",
        },
    },
    commentTeDire: {
        id: "commentTeDire",
        slug: "comment-te-dire",
        ean: "9782221263150",
        title: "Comment te dire ?",
        author: "Genevieve Kingston",
        imprint: "Robert Laffont",
        genre: "novel",
        format: "grandFormat",
        price: 21.9,
        ebookPrice: 14.99,
        pages: 368,
        published: "2026-01-08",
        summary: {
            fr: "Dans une maison californienne bordée de ginkgos, une fillette apprend qu'elle devra bientôt grandir sans sa mère. Pour garder le lien, celle-ci prépare un coffre de lettres et de cadeaux à ouvrir, anniversaire après anniversaire.",
            en: "In a Californian house lined with ginkgo trees, a young girl learns she will soon grow up without her mother. To stay close, her mother fills a chest with letters and gifts to open, birthday after birthday.",
        },
        badge: {
            fr: "Sélection du Grand Prix des lectrices de ELLE",
            en: "Grand Prix des lectrices de ELLE selection",
        },
        reactions: 538,
        referrerReward: 2,
        refereeReward: 1,
        cover: {
            paper: "#f6d9cf",
            ink: "#5a2230",
            accent: "#f1b8a6",
            motif: "envelope",
        },
    },
    robeDeMariee: {
        id: "robeDeMariee",
        slug: "la-robe-de-mariee",
        ean: "9782258213913",
        title: "La Robe de mariée",
        author: "Danielle Steel",
        imprint: "Presses de la Cité",
        genre: "novel",
        format: "grandFormat",
        price: 20.9,
        ebookPrice: 13.99,
        pages: 336,
        published: "2026-05-07",
        summary: {
            fr: "San Francisco, 1929 : Eleanor Deveraux doit se marier dans une robe signée Jeanne Lanvin. Le krach emporte ce monde, et la robe, dernière trace de la fortune familiale, passe de mère en fille sur quatre générations.",
            en: "San Francisco, 1929: Eleanor Deveraux is to marry in a gown by Jeanne Lanvin. The crash sweeps that world away, and the dress, the family fortune's last trace, passes from mother to daughter over four generations.",
        },
        reactions: 1104,
        referrerReward: 2,
        refereeReward: 1,
        cover: {
            paper: "#faf6f1",
            ink: "#7a5a3a",
            accent: "#d9b98c",
            motif: "veil",
        },
    },
    ombresDuMonde: {
        id: "ombresDuMonde",
        slug: "les-ombres-du-monde",
        title: "Les Ombres du monde",
        author: "Michel Bussi",
        imprint: "Presses de la Cité",
        genre: "novel",
        format: "grandFormat",
        price: 23.9,
        ebookPrice: 16.99,
        pages: 576,
        published: "2025-08-14",
        summary: {
            fr: "De 1990 à 2024, le capitaine français Jorik Arteta et Espérance, jeune institutrice rwandaise, traversent l'attentat du 6 avril 1994 et les cent jours de terreur qui suivent. Trois générations reviennent au Rwanda, chacune en quête de sa vérité parmi les fantômes du passé.",
            en: "From 1990 to 2024, French captain Jorik Arteta and Espérance, a young Rwandan teacher, live through the 6 April 1994 attack and the hundred days of terror that follow. Three generations return to Rwanda, each seeking its own truth among the ghosts of the past.",
        },
        badge: {
            fr: "Sélection Prix Renaudot 2025",
            en: "Prix Renaudot 2025 selection",
        },
        reactions: 1532,
        referrerReward: 2.5,
        refereeReward: 1,
        cover: {
            paper: "#2a1a12",
            ink: "#f2c46b",
            accent: "#b5452b",
            motif: "dusk",
        },
    },
    aRetardement: {
        id: "aRetardement",
        slug: "retardement",
        title: "À retardement",
        author: "Franck Thilliez",
        imprint: "Pocket",
        genre: "thriller",
        format: "poche",
        price: 9.6,
        pages: 480,
        published: "2026-04-28",
        summary: {
            fr: "La psychiatre Éléonore Hourdel accueille un patient délirant qui vient de pousser un voyageur sur les rails. À cinquante kilomètres de là, le commandant Sharko découvre le corps d'un homme dans une maison où l'assassin n'a laissé aucune trace.",
            en: "Psychiatrist Éléonore Hourdel admits a delusional patient who has just pushed a passenger onto the tracks. Fifty kilometres away, Commander Sharko finds a man's body in a house where the killer left no trace.",
        },
        reactions: 2087,
        referrerReward: 1,
        refereeReward: 0.4,
        cover: {
            paper: "#f2f0ea",
            ink: "#111111",
            accent: "#c81e2b",
            motif: "clock",
        },
    },
    pourRienAuMonde: {
        id: "pourRienAuMonde",
        slug: "pour-rien-au-monde",
        ean: "9782221254929",
        title: "Pour rien au monde",
        author: "Ken Follett",
        imprint: "Robert Laffont",
        genre: "thriller",
        format: "grandFormat",
        price: 24.9,
        pages: 880,
        published: "2021-11-16",
        summary: {
            fr: "Une crise internationale peut-elle dégénérer en troisième guerre mondiale ? Des agents secrets sur la piste de trafiquants au Sahara, une jeune veuve en route vers l'Europe, un dirigeant chinois face aux faucons de son propre camp et une présidente américaine : les grandes puissances se retrouvent prises au piège de leurs alliances.",
            en: "Can an international crisis spiral into a third world war? Spies tracking traffickers in the Sahara, a young widow heading for Europe, a Chinese official facing hawks in his own camp and an American president: the great powers end up trapped by their alliances.",
        },
        reactions: 3410,
        referrerReward: 2.5,
        refereeReward: 1,
        cover: {
            paper: "#0d2a45",
            ink: "#f5f1e8",
            accent: "#c9a227",
            motif: "globe",
        },
    },
};

/** Order of the books sub-explorer grid and of lisez.com's best-seller rail. */
export const bestsellers: readonly BookId[] = [
    "routeDuDiable",
    "queLaMort",
    "pensionItalie",
    "ombresDuMonde",
    "commentTeDire",
    "robeDeMariee",
    "aRetardement",
    "pourRienAuMonde",
];

/** The book Camille shares and Inès buys: the thread of the whole demo. */
export const heroBookId: BookId = "routeDuDiable";

/** The next book Camille opens from the wallet's books explorer. */
export const explorerPickId: BookId = "queLaMort";

export const maxReferrerReward = Math.max(
    ...bestsellers.map((id) => books[id].referrerReward)
);
