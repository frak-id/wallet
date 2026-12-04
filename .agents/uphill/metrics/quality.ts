/**
 * Correctness and hygiene of the monorepo, read from the tools that own each rule: tsc, biome,
 * vitest, knip and the comment budget. Each workspace, test file or source file is an item.
 */
import {
    appendFileSync,
    existsSync,
    mkdtempSync,
    readFileSync,
    rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { checkFile, repoFiles } from "../../../scripts/check-comments.ts";

const root = join(import.meta.dir, "../../..");
process.chdir(root);
const out = process.env.UPHILL_METRICS;
if (!out) throw new Error("UPHILL_METRICS is not set");
const write = (line: string) => appendFileSync(out, `${line}\n`);
const quote = (s: string) =>
    `"${s.replace(/["\\]/g, "\\$&").replace(/\s+/g, " ").slice(0, 300)}"`;
const check = (metric: string, item: string, failure: string | null) =>
    write(
        `${metric} ${quote(item)} ${failure === null ? "pass" : `fail note ${quote(failure)}`}`
    );

const tmp = mkdtempSync(join(tmpdir(), "uphill-quality-"));
process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));

async function exec(cmd: string[], cwd = root) {
    const proc = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
    const [stdout, stderr, code] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited,
    ]);
    return { stdout, stderr, code };
}

const rootPkg = (await Bun.file("package.json").json()) as {
    workspaces: { packages: string[] };
};
const workspaces = rootPkg.workspaces.packages
    .flatMap((glob) => [...new Bun.Glob(`${glob}/package.json`).scanSync(".")])
    .map((p) => p.replace(/\/package\.json$/, ""))
    .sort();
const workspaceOf = (file: string) =>
    workspaces.find((w) => file.startsWith(`${w}/`)) ??
    (file.startsWith("scripts/") ? "scripts" : "(root)");

// Workspaces typecheck in parallel; root `typecheck` runs the same scripts one at a time.
const typed = workspaces.filter((w) =>
    Boolean(
        JSON.parse(readFileSync(join(w, "package.json"), "utf8")).scripts
            ?.typecheck
    )
);
const typechecks = Promise.all(
    typed.map(async (w) => {
        const { stdout, stderr, code } = await exec(
            ["bun", "run", "typecheck"],
            join(root, w)
        );
        const errors = `${stdout}\n${stderr}`
            .split("\n")
            .filter((l) => /error TS\d+/.test(l));
        const failure =
            code === 0
                ? null
                : `${errors.length} errors, first: ${errors[0] ?? stderr.trim().split("\n").at(-1)}`;
        return { w, failure };
    })
);

const knip = exec(["bunx", "knip", "--reporter", "json", "--no-progress"]);
const biome = exec([
    "bunx",
    "biome",
    "lint",
    "--reporter=json",
    "--diagnostic-level=info",
    "--max-diagnostics=none",
    ".",
]);

for (const { w, failure } of await typechecks) check("type-errors", w, failure);

type BiomeDiagnostic = {
    location?: { path?: { file?: string } | string };
    category?: string;
    description?: string;
};
const biomeOut = (await biome).stdout;
const biomeReport = JSON.parse(biomeOut.slice(biomeOut.indexOf("{"))) as {
    diagnostics?: BiomeDiagnostic[];
};
const lintByWorkspace = new Map<string, string[]>();
for (const d of biomeReport.diagnostics ?? []) {
    const path = d.location?.path;
    const file = typeof path === "string" ? path : (path?.file ?? "");
    const w = workspaceOf(file);
    lintByWorkspace.set(w, [
        ...(lintByWorkspace.get(w) ?? []),
        `${file}: ${d.category} ${d.description ?? ""}`,
    ]);
}
for (const w of [...workspaces, "scripts"]) {
    const found = lintByWorkspace.get(w) ?? [];
    check(
        "lint",
        w,
        found.length === 0
            ? null
            : `${found.length} diagnostics, first: ${found[0]}`
    );
}

// Alone, after the checkers: vitest under a loaded machine turns timeouts into false failures.
await knip;
const vitestJson = join(tmp, "vitest.json");
const testRun = await exec([
    "bun",
    "run",
    "test",
    "--reporter=json",
    `--outputFile=${vitestJson}`,
]);
if (!existsSync(vitestJson)) {
    console.error(testRun.stderr.slice(-4000));
    throw new Error(`vitest wrote no report (exit ${testRun.code})`);
}
type TestFile = {
    name: string;
    status: string;
    message?: string;
    assertionResults: {
        status: string;
        fullName: string;
        failureMessages: string[];
    }[];
};
const vitest = JSON.parse(readFileSync(vitestJson, "utf8")) as {
    testResults: TestFile[];
};
for (const file of vitest.testResults) {
    const failed = file.assertionResults.find((a) => a.status === "failed");
    const failure =
        file.status === "passed"
            ? null
            : failed
              ? `${failed.fullName}: ${failed.failureMessages[0]?.split("\n")[0] ?? ""}`
              : (file.message?.split("\n")[0] ?? file.status);
    check("tests", relative(root, file.name), failure);
}

const sources = repoFiles();
for (const file of sources) {
    const findings = checkFile(file);
    const first = findings[0];
    check(
        "comment-budget",
        file,
        first
            ? `${findings.length} findings, line ${first.line} ${first.rule}: ${first.detail}`
            : null
    );
}

type KnipIssue = { file: string } & Record<string, unknown>;
const knipOut = (await knip).stdout;
const knipReport = JSON.parse(knipOut.slice(knipOut.indexOf("{"))) as {
    issues: KnipIssue[];
};
const unused = new Map<string, string[]>();
for (const issue of knipReport.issues) {
    const kinds = Object.entries(issue).flatMap(([kind, value]) => {
        if (kind === "file") return [];
        const names = Array.isArray(value)
            ? value
            : Object.values((value as Record<string, unknown>) ?? {});
        return names.length === 0 ? [] : [`${names.length} ${kind}`];
    });
    if (kinds.length > 0) unused.set(issue.file, kinds);
}
for (const file of sources.filter((f) => /\.tsx?$/.test(f))) {
    check(
        "unused-code",
        file,
        unused.has(file) ? `knip: ${unused.get(file)?.join(", ")}` : null
    );
}

// Each escape hatch drops a guarantee the compiler or linter would otherwise hold. Tests may cast.
const HATCHES =
    /biome-ignore|@ts-expect-error|@ts-ignore|as unknown as|as any\b/g;
const hatches = new Map<string, number>();
for (const file of sources.filter(
    (f) => !/\.(test|spec)\.tsx?$|^\.agents\//.test(f)
)) {
    const n = readFileSync(file, "utf8").match(HATCHES)?.length ?? 0;
    hatches.set(workspaceOf(file), (hatches.get(workspaceOf(file)) ?? 0) + n);
}
for (const [w, n] of [...hatches].sort())
    write(`escape-hatches ${quote(w)} ${n}`);
