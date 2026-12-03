import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Lang } from "../common";

export type ShopifyApp = {
    clientId: string;
    /** The app's handle in admin URLs: `/apps/<handle>`. */
    handle: string;
    /** The name Shopify's admin shows in its sidebar. */
    name: string;
};

const APP_CONFIGS = {
    prod: "shopify.app.production.toml",
    dev: "shopify.app.development.toml",
};

export type AppChannel = keyof typeof APP_CONFIGS;

/** The app's identity, read from its Shopify CLI config so it cannot drift from the deployed app. */
export function shopifyApp(
    shopifyDir: string,
    channel: AppChannel
): ShopifyApp {
    const file = join(shopifyDir, APP_CONFIGS[channel]);
    const toml = readFileSync(file, "utf8");
    const key = (name: string) => {
        const value = toml.match(new RegExp(`^${name} = "([^"]+)"`, "m"))?.[1];
        if (!value) throw new Error(`No top-level ${name} in ${file}`);
        return value;
    };
    return {
        clientId: key("client_id"),
        handle: key("handle"),
        name: key("name"),
    };
}

type AdminString = {
    en: string;
    /** Best known French text; `frVerified` is set once it was read in a French admin. */
    fr: string;
    frVerified?: true;
};

// Shopify's own UI, as the accessibility tree names it. English was read in the admin;
// every French entry is a guess until someone has compared it with a French admin.
const ADMIN_STRINGS = {
    install: { en: "Install", fr: "Installer", frVerified: true },
    save: { en: "Save", fr: "Enregistrer", frVerified: true },
    exitEditor: { en: "Exit", fr: "Quitter", frVerified: true },
    apps: { en: "Apps", fr: "Applications", frVerified: true },
    // The add-block dialog shortens the tab in French only.
    appBlocksTab: { en: "Apps", fr: "Applis", frVerified: true },
    appEmbeds: {
        en: "App embeds",
        fr: "Intégrations d'applications",
        frVerified: true,
    },
    openSectionsPanel: {
        en: "Open sections panel",
        fr: "Ouvrir le panneau des sections",
        frVerified: true,
    },
    addSection: {
        en: "Add section",
        fr: "Ajouter une section",
        frVerified: true,
    },
    addBlock: { en: "Add block", fr: "Ajouter un bloc", frVerified: true },
    enableEmbed: {
        en: "Enable {{name}}",
        fr: "Activer {{name}}",
        frVerified: true,
    },
    disableEmbed: {
        en: "Disable {{name}}",
        fr: "Désactiver {{name}}",
        frVerified: true,
    },
    dismissNotification: {
        en: "Dismiss notification",
        fr: "Ignorer la notification",
    },
    productInformation: {
        en: "Product information",
        fr: "Informations produits",
        frVerified: true,
    },
    buyButtons: { en: "Buy buttons", fr: "Boutons d'achat", frVerified: true },
    imageBanner: {
        en: "Image banner",
        fr: "Bannière avec image",
        frVerified: true,
    },
    openSubItems: {
        en: "Open sub items menu",
        fr: "Ouvrir le menu des sous-éléments",
        frVerified: true,
    },
    devStoreBadge: { en: "dev", fr: "dev", frVerified: true },
    grantAccess: { en: "Update", fr: "Mettre à jour", frVerified: true },
    addFiles: { en: "Add files", fr: "Ajouter des fichiers", frVerified: true },
    storefrontPassword: {
        en: "Password",
        fr: "Mot de passe",
        frVerified: true,
    },
    addedBlocks: { en: "Added", fr: "Ajoutés", frVerified: true },
    goToBlock: { en: "Go to block", fr: "Accéder au bloc", frVerified: true },
    removeBlock: {
        en: "Remove block",
        fr: "Supprimer le bloc",
        frVerified: true,
    },
} satisfies Record<string, AdminString>;

export type AdminKey = keyof typeof ADMIN_STRINGS;

export type Admin = (key: AdminKey, vars?: Record<string, string>) => string;

/** The admin strings that `lang` has not verified; empty for English. */
export function unverifiedAdminStrings(lang: Lang): AdminKey[] {
    if (lang === "en") return [];
    return (Object.keys(ADMIN_STRINGS) as AdminKey[]).filter(
        (key) => !("frVerified" in ADMIN_STRINGS[key])
    );
}

export function createAdmin(lang: Lang): Admin {
    return (key, vars = {}) => {
        const text: string | undefined = ADMIN_STRINGS[key][lang];
        if (!text) {
            throw new Error(
                `No ${lang} text for the Shopify string "${key}" in shopify/admin.ts`
            );
        }
        return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
            const value = vars[name];
            if (value === undefined)
                throw new Error(`"${key}" needs {{${name}}}`);
            return value;
        });
    };
}

/** The name of a theme block, read from its Liquid schema so it cannot drift from the extension. */
export function blockName(
    shopifyDir: string,
    block: "listener" | "banner" | "referral_button"
): string {
    const file = join(
        shopifyDir,
        "extensions/theme-components/blocks",
        `${block}.liquid`
    );
    const name = readFileSync(file, "utf8").match(/"name":\s*"([^"]+)"/)?.[1];
    if (!name) throw new Error(`No block name in ${file}`);
    return name;
}
