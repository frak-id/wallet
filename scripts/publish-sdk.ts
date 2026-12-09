#!/usr/bin/env bun
// `npm publish`, not `bun publish`: bun cannot do the npm OIDC exchange
// (oven-sh/bun#22423). `bun pm pack` still resolves `workspace:`/`catalog:`.
import { spawnSync } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

// Dependency order: a package is published after everything it depends on.
const PACKAGE_DIRS = [
    "packages/rpc",
    "sdk/core",
    "sdk/legacy",
    "sdk/react",
    "sdk/components",
];

const RUNTIME_FIELDS = [
    "dependencies",
    "peerDependencies",
    "optionalDependencies",
] as const;

export type CommandResult = {
    status: number;
    stdout: string;
    stderr?: string;
};
export type Run = (
    cmd: string,
    args: string[],
    opts?: { cwd?: string }
) => CommandResult;

export type Exports = string | null | Exports[] | { [key: string]: Exports };

type Manifest = {
    name: string;
    version: string;
    exports?: Exports;
} & Partial<Record<(typeof RUNTIME_FIELDS)[number], Record<string, string>>>;

// Workspace consumers (the listener, the apps in dev) resolve these to `src/`; a merchant's
// bundler sets `production` too and would then import TS it cannot compile.
const SOURCE_CONDITIONS = new Set(["development", "production"]);

export function stripSourceConditions(exports: Exports): Exports {
    if (Array.isArray(exports)) return exports.map(stripSourceConditions);
    if (typeof exports !== "object" || exports === null) return exports;
    return Object.fromEntries(
        Object.entries(exports)
            .filter(([condition]) => !SOURCE_CONDITIONS.has(condition))
            .map(([key, value]) => [key, stripSourceConditions(value)])
    );
}

function exportTargets(exports: Exports): string[] {
    if (typeof exports === "string") return [exports];
    if (exports === null) return [];
    return Object.values(exports).flatMap(exportTargets);
}

// `null` is a legitimate target (it excludes a subpath); an object with no key left is not.
function emptyEntries(exports: Exports, at = "exports"): string[] {
    if (exports === null || typeof exports === "string") return [];
    const entries = Object.entries(exports);
    if (entries.length === 0) return [`${at} has no target left`];
    return entries.flatMap(([key, value]) =>
        emptyEntries(value, `${at}[${JSON.stringify(key)}]`)
    );
}

/** Exports entries a consumer cannot load from the package in `dir`. */
export function brokenExportTargets(exports: Exports, dir: string): string[] {
    const missing = exportTargets(exports).flatMap((target) => {
        if (/\.[mc]?tsx?$/.test(target) && !/\.d\.[mc]?ts$/.test(target)) {
            return [`${target} is TypeScript source`];
        }
        const wildcard = target.indexOf("*");
        const file =
            wildcard === -1
                ? target
                : target.slice(0, target.lastIndexOf("/", wildcard) + 1);
        return existsSync(path.join(dir, file))
            ? []
            : [`${target} is not in the package`];
    });
    return [...emptyEntries(exports), ...missing];
}

export function isOnRegistry(version: string, view: CommandResult): boolean {
    if (view.status !== 0) {
        if (errorCode(view.stdout) === "E404") return false;
        throw new Error(
            `npm view failed (exit ${view.status}): ${output(view) || "no output"}`
        );
    }
    if (view.stdout.trim() === "") return false;
    const parsed: unknown = JSON.parse(view.stdout);
    return (Array.isArray(parsed) ? parsed : [parsed]).includes(version);
}

function errorCode(stdout: string): string | undefined {
    try {
        const parsed: { error?: { code?: string } } = JSON.parse(stdout);
        return parsed.error?.code;
    } catch {
        return undefined;
    }
}

function unresolvedSpecs(manifest: Manifest): string[] {
    return RUNTIME_FIELDS.flatMap((field) =>
        Object.entries(manifest[field] ?? {})
            .filter(([, spec]) => /^(workspace|catalog):/.test(spec))
            .map(([dep, spec]) => `${field}.${dep}: ${spec}`)
    );
}

function output({ stdout, stderr = "" }: CommandResult): string {
    return `${stdout}${stderr}`.trim();
}

function succeed(label: string, result: CommandResult): string {
    if (result.status !== 0) {
        throw new Error(
            `${label} failed (exit ${result.status}): ${output(result)}`
        );
    }
    return result.stdout;
}

/** Packs the workspace package in `cwd` into `dest` and returns the directory npm should publish. */
function packForRegistry(
    id: string,
    cwd: string,
    dest: string,
    run: Run
): string {
    succeed(
        `bun pm pack ${id}`,
        run("bun", ["pm", "pack", "--destination", dest], { cwd })
    );
    const tarballs = readdirSync(dest).filter((f) => f.endsWith(".tgz"));
    if (tarballs.length !== 1) {
        throw new Error(
            `${id}: expected one tarball, found ${tarballs.length}`
        );
    }
    const extracted = path.join(dest, "extracted");
    mkdirSync(extracted);
    succeed(
        `tar ${id}`,
        run("tar", ["-xzf", path.join(dest, tarballs[0]), "-C", extracted])
    );
    const packageDir = path.join(extracted, "package");
    const manifestPath = path.join(packageDir, "package.json");
    const packed: Manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const unresolved = unresolvedSpecs(packed);
    if (unresolved.length > 0) {
        throw new Error(
            `${id}: packed manifest still has unresolved specs: ${unresolved.join(", ")}`
        );
    }
    if (packed.exports !== undefined) {
        packed.exports = stripSourceConditions(packed.exports);
        const broken = brokenExportTargets(packed.exports, packageDir);
        if (broken.length > 0) {
            throw new Error(
                `${id}: packed exports point where a consumer cannot load: ${broken.join(", ")}`
            );
        }
        writeFileSync(manifestPath, `${JSON.stringify(packed, null, 2)}\n`);
    }
    return packageDir;
}

export function publishSdk(options: {
    root: string;
    run: Run;
    tag?: string;
    dryRun?: boolean;
    log?: (line: string) => void;
}): void {
    const { root, run, tag, dryRun = false, log = console.log } = options;
    const work = mkdtempSync(path.join(tmpdir(), "publish-sdk-"));
    try {
        // Every package is packed and checked before the first publish, so a failing check leaves no partial release.
        const ready = PACKAGE_DIRS.flatMap((dir, index) => {
            const cwd = path.join(root, dir);
            const { name, version }: Manifest = JSON.parse(
                readFileSync(path.join(cwd, "package.json"), "utf8")
            );
            const id = `${name}@${version}`;
            if (
                !dryRun &&
                isOnRegistry(
                    version,
                    run("npm", ["view", id, "version", "--json"])
                )
            ) {
                log(`⏭️  ${id} already on the registry, skipped`);
                return [];
            }
            const dest = path.join(work, String(index));
            mkdirSync(dest);
            return [{ id, packageDir: packForRegistry(id, cwd, dest, run) }];
        });
        for (const { id, packageDir } of ready) {
            if (dryRun) {
                log(`🔎 ${id} packs with loadable exports`);
                continue;
            }
            // The directory, not bun's tarball: npm repacks it with the rewritten manifest.
            const published = run("npm", [
                "publish",
                packageDir,
                "--access",
                "public",
                "--ignore-scripts",
                ...(tag ? ["--tag", tag] : []),
            ]);
            succeed(`npm publish ${id}`, published);
            // npm's output carries the provenance / transparency-log URL.
            log(`✅ ${id} published\n${output(published)}`);
        }
    } finally {
        rmSync(work, { recursive: true, force: true });
    }
}

const spawnRun: Run = (cmd, args, opts) => {
    const result = spawnSync(cmd, args, { cwd: opts?.cwd, encoding: "utf8" });
    if (result.error) throw result.error;
    return {
        status: result.status ?? 1,
        stdout: result.stdout,
        stderr: result.stderr,
    };
};

function main(): void {
    const tagIndex = process.argv.indexOf("--tag");
    const tag = tagIndex === -1 ? undefined : process.argv[tagIndex + 1];
    if (tagIndex !== -1 && !tag) throw new Error("--tag needs a value");
    const dryRun = process.argv.includes("--dry-run");
    publishSdk({ root: REPO_ROOT, run: spawnRun, tag, dryRun });
}

if (import.meta.main) {
    try {
        main();
    } catch (error) {
        console.error(`❌ ${error instanceof Error ? error.message : error}`);
        process.exit(1);
    }
}
