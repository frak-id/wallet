/**
 * Fails when a workspace's `src/types/i18n/resources.d.ts` has drifted from the EN
 * locale it is generated from: the generated literals are values rather than key
 * constraints, so an unregenerated `translation.json` edit type-checks clean.
 * Regenerate with `bun run --cwd <workspace> i18n:types`.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const WORKSPACES = ["packages/wallet-shared", "apps/business"] as const;
const GENERATED = "src/types/i18n/resources.d.ts";

const scratch = mkdtempSync(join(tmpdir(), "ce-i18n-types-"));
const stale: string[] = [];

try {
    for (const [index, workspace] of WORKSPACES.entries()) {
        const candidate = join(scratch, `${index}.d.ts`);
        try {
            execFileSync(
                "bun",
                [
                    "run",
                    "i18next-resources-for-ts",
                    "interface",
                    "-i",
                    "./src/i18n/locales/en/",
                    "-o",
                    candidate,
                ],
                { cwd: join(ROOT, workspace), stdio: "pipe" }
            );
        } catch (error) {
            if (error instanceof Error && "status" in error) {
                const detail =
                    "stderr" in error ? String(error.stderr) : error.message;
                console.error(
                    `i18n type generation failed for ${workspace}:\n${detail}`
                );
                process.exit(1);
            }
            throw error;
        }

        const committed = readFileSync(
            join(ROOT, workspace, GENERATED),
            "utf8"
        );
        if (committed !== readFileSync(candidate, "utf8")) {
            stale.push(workspace);
        }
    }
} finally {
    rmSync(scratch, { recursive: true, force: true });
}

for (const workspace of stale) {
    console.error(
        `❌ ${workspace}/${GENERATED} is stale.\n` +
            `   Run: bun run --cwd ${workspace} i18n:types`
    );
}
if (stale.length > 0) {
    process.exit(1);
}
console.log("✅ i18n types match the EN locale");
