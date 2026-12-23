import type { Lang } from "@/i18n";

export type PersonaId = "camille" | "ines";

export type Persona = {
    id: PersonaId;
    firstName: string;
    lastName: string;
    /** Instagram handle, without the `@`. */
    handle: string;
    email: string;
    phone: string;
    address: { line: string; city: string };
    card: { brand: "Visa" | "Mastercard"; last4: string };
    role: Record<Lang, string>;
    /** Avatar art: background + skin + hair tones. */
    look: { background: string; skin: string; hair: string };
};

export const personas: Record<PersonaId, Persona> = {
    camille: {
        id: "camille",
        firstName: "Camille",
        lastName: "Roux",
        handle: "camille.lit",
        email: "camille.roux@icloud.com",
        phone: "+33 6 24 71 58 09",
        address: { line: "27 rue de la Roquette", city: "75011 Paris" },
        card: { brand: "Visa", last4: "6203" },
        role: {
            fr: "La lectrice qui recommande",
            en: "The reader who recommends",
        },
        look: { background: "#f2d3b3", skin: "#e6b08c", hair: "#7a3b1d" },
    },
    ines: {
        id: "ines",
        firstName: "Inès",
        lastName: "Haddad",
        handle: "ines.hdd",
        email: "ines.haddad@gmail.com",
        phone: "+33 7 63 19 42 87",
        address: { line: "14 rue Sainte-Catherine", city: "33000 Bordeaux" },
        card: { brand: "Mastercard", last4: "5148" },
        role: { fr: "L'amie qui découvre", en: "The friend who discovers" },
        look: { background: "#cfe0d4", skin: "#b9805f", hair: "#1c1512" },
    },
};

export function fullName(persona: Persona): string {
    return `${persona.firstName} ${persona.lastName}`;
}
