export const findingKinds = [
    "overflow",
    "clip",
    "focus",
    "overlay",
    "name",
    "pointer",
] as const;
export type FindingKind = (typeof findingKinds)[number];

export type Finding = { kind: FindingKind; detail: string };

export const findingKey = (kind: FindingKind, storyId: string) =>
    `${kind}:${storyId}`;

/** Story ids hold no colon, so the first one splits the key. */
export function parseFindingKey(key: string) {
    const [kind, ...rest] = key.split(":");
    return {
        kind: findingKinds.find((k) => k === kind),
        storyId: rest.join(":"),
    };
}
