/**
 * Debt the gates let through or hold flat, read from the tools that own each rule: biome at info level, knip and
 * the comment budget. Each workspace or source file is an item. Needs no build.
 */
import { readFileSync } from "node:fs";
import { checkFile, repoFiles } from "../../../scripts/check-comments.ts";
import { quote, root, write } from "./lib.ts";

process.chdir(root);
const check = (metric: string, item: string, failure: string | null) =>
    write(
        `${metric} ${quote(item)} ${failure === null ? "pass" : `fail note ${quote(failure)}`}`
    );

const stdoutOf = (cmd: string[]) =>
    new Response(
        Bun.spawn(cmd, { cwd: root, stdout: "pipe", stderr: "ignore" }).stdout
    ).text();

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

const knip = stdoutOf(["bunx", "knip", "--reporter", "json", "--no-progress"]);
const biome = stdoutOf([
    "bunx",
    "biome",
    "lint",
    "--reporter=json",
    "--diagnostic-level=info",
    "--max-diagnostics=none",
    ".",
]);

type BiomeDiagnostic = {
    location?: { path?: { file?: string } | string };
    category?: string;
    description?: string;
};
const biomeOut = await biome;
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
const knipOut = await knip;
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
