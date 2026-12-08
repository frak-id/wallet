import type {
    CreatePromotionInput,
    PromotionAdmin,
    UpdatePromotionInput,
} from "@frak-labs/backend-elysia/orchestration/schemas";
import { nextHour, toDate, toLocalInput } from "./format";

export type PromotionRecipient = PromotionAdmin["recipients"][number];

export const PROMOTION_RECIPIENTS: readonly PromotionRecipient[] = [
    "referrer",
    "referee",
    "welcome_bonus",
];

const MIN_MULTIPLIER = 1.01;
const MAX_MULTIPLIER = 10;
const MAX_BUDGET = 1_000_000_000;
const DEFAULT_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;
const MAX_NAME_LENGTH = 80;

export type PromotionDraft = {
    code: string;
    name: string;
    multiplier: string;
    startsAt: string;
    endsAt: string;
    budget: string;
};

export type PromotionScope = {
    recipients: PromotionRecipient[];
    allBrands: boolean;
    merchantIds: string[];
};

export type PromotionIssue =
    | "code"
    | "name"
    | "multiplier"
    | "recipients"
    | "brands"
    | "window"
    | "ended"
    | "budget"
    | "budgetBelowSpent";

export function initialDraft(promotion?: PromotionAdmin): PromotionDraft {
    if (promotion) {
        return {
            code: promotion.code,
            name: promotion.name,
            multiplier: String(promotion.multiplier),
            startsAt: toLocalInput(toDate(promotion.startsAt) ?? new Date()),
            endsAt: toLocalInput(toDate(promotion.endsAt) ?? new Date()),
            budget: String(promotion.budget),
        };
    }
    const start = nextHour();
    return {
        code: "",
        name: "",
        multiplier: "2",
        startsAt: toLocalInput(start),
        endsAt: toLocalInput(new Date(start.getTime() + DEFAULT_DURATION_MS)),
        budget: "",
    };
}

export function initialScope(promotion?: PromotionAdmin): PromotionScope {
    return {
        recipients: promotion?.recipients ?? [...PROMOTION_RECIPIENTS],
        allBrands: promotion ? promotion.merchants === null : true,
        merchantIds: promotion?.merchants?.map(({ id }) => id) ?? [],
    };
}

/** Mirrors the backend schema; `spent` is what an edited promotion already used. */
export function validatePromotion(
    draft: PromotionDraft,
    scope: PromotionScope,
    { creating, spent }: { creating: boolean; spent: number }
): PromotionIssue[] {
    const issues: PromotionIssue[] = [];
    const name = draft.name.trim();
    const multiplier = Number(draft.multiplier);
    const budget = Number(draft.budget);
    const start = new Date(draft.startsAt).getTime();
    const end = new Date(draft.endsAt).getTime();

    if (creating && !CODE_PATTERN.test(draft.code)) issues.push("code");
    if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
        issues.push("name");
    }
    if (!(multiplier >= MIN_MULTIPLIER && multiplier <= MAX_MULTIPLIER)) {
        issues.push("multiplier");
    }
    if (scope.recipients.length === 0) issues.push("recipients");
    if (!scope.allBrands && scope.merchantIds.length === 0) {
        issues.push("brands");
    }
    if (!(end > start)) issues.push("window");
    if (creating && end <= Date.now()) issues.push("ended");
    if (!(budget > 0 && budget <= MAX_BUDGET)) issues.push("budget");
    else if (budget < spent) issues.push("budgetBelowSpent");
    return issues;
}

export function toPromotionFields(
    draft: PromotionDraft,
    scope: PromotionScope
): Omit<CreatePromotionInput, "code"> {
    return {
        name: draft.name.trim(),
        multiplier: Number(draft.multiplier),
        recipients: scope.recipients,
        merchantIds: scope.allBrands ? null : scope.merchantIds,
        startsAt: new Date(draft.startsAt),
        endsAt: new Date(draft.endsAt),
        budget: Number(draft.budget),
    };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((item) => b.includes(item));
}

function brandSelection(scope: PromotionScope): string[] | null {
    return scope.allBrands ? null : scope.merchantIds;
}

function sameBrands(a: PromotionScope, b: PromotionScope): boolean {
    const first = brandSelection(a);
    const second = brandSelection(b);
    if (first === null || second === null) return first === second;
    return sameSet(first, second);
}

/** The PATCH body: only what differs from the initial form, dates compared as typed. */
export function diffPromotion(
    initial: { draft: PromotionDraft; scope: PromotionScope },
    draft: PromotionDraft,
    scope: PromotionScope
): UpdatePromotionInput {
    const fields = toPromotionFields(draft, scope);
    const changes: UpdatePromotionInput = {};
    if (draft.name.trim() !== initial.draft.name.trim()) {
        changes.name = fields.name;
    }
    if (Number(draft.multiplier) !== Number(initial.draft.multiplier)) {
        changes.multiplier = fields.multiplier;
    }
    if (!sameSet(scope.recipients, initial.scope.recipients)) {
        changes.recipients = fields.recipients;
    }
    if (!sameBrands(scope, initial.scope))
        changes.merchantIds = fields.merchantIds;
    if (draft.startsAt !== initial.draft.startsAt) {
        changes.startsAt = fields.startsAt;
    }
    if (draft.endsAt !== initial.draft.endsAt) changes.endsAt = fields.endsAt;
    if (Number(draft.budget) !== Number(initial.draft.budget)) {
        changes.budget = fields.budget;
    }
    return changes;
}
