// Public project tokens and the managed proxy of Frak's PostHog projects; all ship in bundles.
const POSTHOG_HOST = "https://e.frak.id";

/** PostHog EU cloud: the API host (source maps, Endpoints) and the ingestion host behind the proxy. */
export const POSTHOG_API_HOST = "https://eu.posthog.com";
export const POSTHOG_INGEST_HOST = "https://eu.i.posthog.com";

export const POSTHOG_PROJECTS = {
    production: {
        id: 364280,
        token: "phc_ynE8Ez8kzXRo4woBEEqG8Nxs5ZLsj7dvWQ5RDcQwG2Cw",
    },
    dev: {
        id: 376252,
        token: "phc_BxH57LaS5e68n2yiYKK9raELbxBAzVMgM7n8TeeJaDVi",
    },
} as const;

export type PostHogProject =
    (typeof POSTHOG_PROJECTS)[keyof typeof POSTHOG_PROJECTS];

/** Production stages (same rule as infra `isProd`) report to the production project, any other stage to dev; no stage, nowhere. */
export function postHogProject(
    stage: string | undefined
): PostHogProject | undefined {
    if (!stage) return undefined;
    return stage.includes("production") || stage === "prod"
        ? POSTHOG_PROJECTS.production
        : POSTHOG_PROJECTS.dev;
}

/** Build-time `define` entries for PostHog; both are `undefined` without a stage. */
export function postHogDefines(
    stage: string | undefined
): Record<string, string> {
    const project = postHogProject(stage);
    return {
        "process.env.POSTHOG_HOST": project
            ? JSON.stringify(POSTHOG_HOST)
            : "undefined",
        "process.env.POSTHOG_TOKEN": project
            ? JSON.stringify(project.token)
            : "undefined",
    };
}
