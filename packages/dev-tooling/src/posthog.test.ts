import { describe, expect, it } from "vitest";
import { POSTHOG_PROJECTS, postHogDefines, postHogProject } from "./posthog.ts";

describe("postHogProject", () => {
    it.each([
        ["production", POSTHOG_PROJECTS.production],
        ["gcp-production", POSTHOG_PROJECTS.production],
        ["prod", POSTHOG_PROJECTS.production],
        ["product-x", POSTHOG_PROJECTS.dev],
        ["preprod", POSTHOG_PROJECTS.dev],
        ["dev", POSTHOG_PROJECTS.dev],
        ["gcp-staging", POSTHOG_PROJECTS.dev],
        [undefined, undefined],
        ["", undefined],
    ])("maps stage %s", (stage, expected) => {
        expect(postHogProject(stage)).toBe(expected);
    });
});

describe("postHogDefines", () => {
    it("bakes the host and the production token for a production build", () => {
        expect(postHogDefines("production")).toEqual({
            "process.env.POSTHOG_HOST": '"https://e.frak.id"',
            "process.env.POSTHOG_TOKEN": JSON.stringify(
                POSTHOG_PROJECTS.production.token
            ),
        });
    });

    it("bakes the dev token for any other stage", () => {
        expect(postHogDefines("gcp-staging")).toEqual({
            "process.env.POSTHOG_HOST": '"https://e.frak.id"',
            "process.env.POSTHOG_TOKEN": JSON.stringify(
                POSTHOG_PROJECTS.dev.token
            ),
        });
    });

    it("leaves both undefined without a stage", () => {
        expect(postHogDefines(undefined)).toEqual({
            "process.env.POSTHOG_HOST": "undefined",
            "process.env.POSTHOG_TOKEN": "undefined",
        });
    });
});
