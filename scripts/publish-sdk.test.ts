import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
    type CommandResult,
    isOnRegistry,
    publishSdk,
    type Run,
} from "./publish-sdk";

const e404 = (summary: string) =>
    JSON.stringify({ error: { code: "E404", summary } });

describe("isOnRegistry", () => {
    it("skips when npm prints the version in an array", () => {
        expect(
            isOnRegistry("1.5.1", { status: 0, stdout: '[\n  "1.5.1"\n]' })
        ).toBe(true);
    });

    it("skips when older npm prints a bare string", () => {
        expect(isOnRegistry("1.5.1", { status: 0, stdout: '"1.5.1"' })).toBe(
            true
        );
    });

    it("publishes when exit 0 carries no exact match", () => {
        expect(isOnRegistry("1.5.1", { status: 0, stdout: '["1.5.10"]' })).toBe(
            false
        );
        expect(isOnRegistry("1.5.1", { status: 0, stdout: "" })).toBe(false);
    });

    it("publishes when the version is missing on an existing package", () => {
        expect(
            isOnRegistry("99.0.0", {
                status: 1,
                stdout: e404("No match found for version 99.0.0"),
            })
        ).toBe(false);
    });

    it("publishes when the package does not exist at all", () => {
        expect(
            isOnRegistry("1.0.0", {
                status: 1,
                stdout: e404("Not Found - GET https://registry.npmjs.org/x"),
            })
        ).toBe(false);
    });

    it("throws on any other error code", () => {
        expect(() =>
            isOnRegistry("1.0.0", {
                status: 1,
                stdout: JSON.stringify({ error: { code: "E401" } }),
            })
        ).toThrow(/E401/);
    });

    it("throws on a non-zero exit without a parsable E404", () => {
        expect(() =>
            isOnRegistry("1.0.0", { status: 1, stdout: "ECONNRESET" })
        ).toThrow();
        expect(() =>
            isOnRegistry("1.0.0", { status: 1, stdout: "" })
        ).toThrow();
    });

    it("throws on unparsable output from a successful exit", () => {
        expect(() =>
            isOnRegistry("1.0.0", { status: 0, stdout: "<html>" })
        ).toThrow();
    });
});

const PACKAGES = [
    ["packages/rpc", "@frak-labs/frame-connector"],
    ["sdk/core", "@frak-labs/core-sdk"],
    ["sdk/legacy", "@frak-labs/nexus-sdk"],
    ["sdk/react", "@frak-labs/react-sdk"],
    ["sdk/components", "@frak-labs/components"],
] as const;

const slug = (name: string) => name.replace("/", "-");
const nameOf = (tarballSlug: string) =>
    PACKAGES.find(([, name]) => slug(name) === tarballSlug)?.[1] ?? "?";
const nameAt = (root: string, cwd?: string) =>
    PACKAGES.find(([dir]) => path.join(root, dir) === cwd)?.[1] ?? "?";

const ok = (stdout = ""): CommandResult => ({ status: 0, stdout });

const WORKSPACE_EXPORTS = {
    ".": {
        development: "./src/index.ts",
        production: "./src/index.ts",
        import: { types: "./dist/index.d.ts", default: "./dist/index.js" },
    },
};

type Fake = {
    published?: string[];
    packedDeps?: Record<string, Record<string, string>>;
    packedExports?: Record<string, unknown>;
    failPublish?: string;
};

type Published = {
    name: string;
    args: string[];
    manifest: { exports?: unknown };
};

const roots: string[] = [];
afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

function setup(fake: Fake = {}) {
    const root = mkdtempSync(path.join(tmpdir(), "publish-sdk-"));
    roots.push(root);
    for (const [dir, name] of PACKAGES) {
        mkdirSync(path.join(root, dir), { recursive: true });
        writeFileSync(
            path.join(root, dir, "package.json"),
            JSON.stringify({ name, version: "1.2.3" })
        );
    }
    const calls: { cmd: string; args: string[]; cwd?: string }[] = [];
    const published: Published[] = [];
    const handlers: Record<
        string,
        (args: string[], cwd?: string) => CommandResult
    > = {
        "npm view": (args) =>
            fake.published?.includes(args[1])
                ? ok('[\n  "1.2.3"\n]')
                : {
                      status: 1,
                      stdout: JSON.stringify({ error: { code: "E404" } }),
                  },
        "bun pm": (args, cwd) => {
            const name = nameAt(root, cwd);
            const dest = args[args.indexOf("--destination") + 1];
            writeFileSync(path.join(dest, `${slug(name)}.tgz`), "");
            return ok();
        },
        "tar -xzf": (args) => {
            const name = nameOf(path.basename(args[1], ".tgz"));
            const dir = path.join(args[args.indexOf("-C") + 1], "package");
            mkdirSync(path.join(dir, "dist"), { recursive: true });
            writeFileSync(path.join(dir, "dist/index.js"), "");
            writeFileSync(path.join(dir, "dist/index.d.ts"), "");
            writeFileSync(
                path.join(dir, "package.json"),
                JSON.stringify({
                    name,
                    dependencies: fake.packedDeps?.[name] ?? { dep: "^1" },
                    exports: fake.packedExports?.[name] ?? WORKSPACE_EXPORTS,
                })
            );
            return ok();
        },
        "npm publish": (args) => {
            const manifest = JSON.parse(
                readFileSync(path.join(args[1], "package.json"), "utf8")
            );
            if (fake.failPublish === manifest.name) {
                return { status: 1, stdout: "E403" };
            }
            published.push({ name: manifest.name, args, manifest });
            return ok();
        },
    };
    const run: Run = (cmd, args, opts) => {
        calls.push({ cmd, args, cwd: opts?.cwd });
        const handler = handlers[`${cmd} ${args[0]}`];
        if (!handler) throw new Error(`unexpected command ${cmd} ${args}`);
        return handler(args, opts?.cwd);
    };
    return { root, calls, run, published };
}

const publishes = (calls: { cmd: string; args: string[] }[]) =>
    calls.filter((c) => c.cmd === "npm" && c.args[0] === "publish");

describe("publishSdk", () => {
    it("publishes every package in dependency order", () => {
        const { root, run, published } = setup();
        publishSdk({ root, run, log: () => {} });
        expect(published.map((p) => p.name)).toEqual(
            PACKAGES.map(([, name]) => name)
        );
        expect(published[0].args).toEqual([
            "publish",
            expect.stringMatching(/package$/),
            "--access",
            "public",
            "--ignore-scripts",
        ]);
    });

    it("publishes exports without the conditions that point at workspace source", () => {
        const { root, run, published } = setup();
        publishSdk({ root, run, log: () => {} });
        for (const { manifest } of published) {
            expect(manifest.exports).toEqual({
                ".": {
                    import: {
                        types: "./dist/index.d.ts",
                        default: "./dist/index.js",
                    },
                },
            });
        }
    });

    it("rejects an export a consumer would have to compile from TypeScript", () => {
        const { root, run, published } = setup({
            packedExports: {
                "@frak-labs/core-sdk": { ".": { import: "./src/index.ts" } },
            },
        });
        expect(() => publishSdk({ root, run, log: () => {} })).toThrow(
            /core-sdk.*\.\/src\/index\.ts is TypeScript source/
        );
        expect(published).toHaveLength(0);
    });

    it("publishes nothing when the last package fails its check", () => {
        const { root, calls, run } = setup({
            packedExports: {
                "@frak-labs/components": { ".": { import: "./src/index.ts" } },
            },
        });
        expect(() => publishSdk({ root, run, log: () => {} })).toThrow(
            /@frak-labs\/components/
        );
        expect(calls.filter((c) => c.cmd === "tar")).toHaveLength(5);
        expect(publishes(calls)).toHaveLength(0);
    });

    it.each([
        ["after publishing", {}, false],
        [
            "after a failed check",
            {
                packedExports: {
                    "@frak-labs/components": {
                        ".": { import: "./src/index.ts" },
                    },
                },
            },
            true,
        ],
    ])("removes every prepared package %s", (_, fake: Fake, fails) => {
        const { root, calls, run } = setup(fake);
        const publish = () => publishSdk({ root, run, log: () => {} });
        if (fails) expect(publish).toThrow();
        else publish();
        const prepared = calls
            .filter((c) => c.cmd === "bun")
            .map((c) => c.args[c.args.indexOf("--destination") + 1]);
        expect(prepared).toHaveLength(5);
        for (const dest of prepared) expect(existsSync(dest)).toBe(false);
    });

    it("rejects an export whose file is not in the package", () => {
        const { root, run, published } = setup({
            packedExports: {
                "@frak-labs/frame-connector": {
                    ".": { import: "./dist/missing.js" },
                },
            },
        });
        expect(() => publishSdk({ root, run, log: () => {} })).toThrow(
            /\.\/dist\/missing\.js is not in the package/
        );
        expect(published).toHaveLength(0);
    });

    it("rejects a wildcard export whose folder is not in the package", () => {
        const { root, run, published } = setup({
            packedExports: {
                "@frak-labs/frame-connector": { "./lib/*": "./lib/*" },
            },
        });
        expect(() => publishSdk({ root, run, log: () => {} })).toThrow(
            /\.\/lib\/\* is not in the package/
        );
        expect(published).toHaveLength(0);
    });

    it("accepts a wildcard export whose folder ships", () => {
        const { root, run, published } = setup({
            packedExports: {
                "@frak-labs/frame-connector": { "./dist/*": "./dist/*" },
            },
        });
        publishSdk({ root, run, log: () => {} });
        expect(published).toHaveLength(5);
    });

    it("rejects an entry left with no target once the source conditions are gone", () => {
        const { root, run, published } = setup({
            packedExports: {
                "@frak-labs/frame-connector": {
                    ".": WORKSPACE_EXPORTS["."],
                    "./src": {
                        development: "./src/index.ts",
                        production: "./src/index.ts",
                    },
                },
            },
        });
        expect(() => publishSdk({ root, run, log: () => {} })).toThrow(
            /exports\["\.\/src"\] has no target left/
        );
        expect(published).toHaveLength(0);
    });

    it("keeps a null target that excludes a subpath", () => {
        const { root, run, published } = setup({
            packedExports: {
                "@frak-labs/frame-connector": {
                    ".": WORKSPACE_EXPORTS["."],
                    "./internal/*": null,
                },
            },
        });
        publishSdk({ root, run, log: () => {} });
        expect(published[0].manifest.exports).toMatchObject({
            "./internal/*": null,
        });
    });

    it("checks every package on a dry run without asking the registry or publishing", () => {
        const { root, calls, run } = setup({
            published: ["@frak-labs/core-sdk@1.2.3"],
        });
        publishSdk({ root, run, dryRun: true, log: () => {} });
        expect(calls.filter((c) => c.cmd === "npm")).toEqual([]);
        expect(calls.filter((c) => c.cmd === "tar")).toHaveLength(5);
    });

    it("skips a package already on the registry without packing or publishing it", () => {
        const { root, calls, run } = setup({
            published: ["@frak-labs/core-sdk@1.2.3"],
        });
        publishSdk({ root, run, log: () => {} });
        expect(publishes(calls)).toHaveLength(4);
        expect(
            calls.filter((c) => c.cmd === "bun").map((c) => c.cwd)
        ).not.toContain(path.join(root, "sdk/core"));
    });

    it("stops at the first failing publish and throws", () => {
        const { root, calls, run } = setup({
            failPublish: "@frak-labs/core-sdk",
        });
        expect(() => publishSdk({ root, run, log: () => {} })).toThrow(
            /@frak-labs\/core-sdk/
        );
        expect(publishes(calls)).toHaveLength(2);
    });

    it.each(["workspace:*", "catalog:"])(
        "rejects a packed manifest still holding %s before publishing it",
        (spec) => {
            const { root, calls, run } = setup({
                packedDeps: { "@frak-labs/core-sdk": { dep: spec } },
            });
            expect(() => publishSdk({ root, run, log: () => {} })).toThrow(
                spec
            );
            expect(publishes(calls)).toHaveLength(0);
        }
    );

    it("passes --tag to npm publish", () => {
        const { root, calls, run } = setup();
        publishSdk({ root, run, tag: "beta", log: () => {} });
        for (const call of publishes(calls)) {
            expect(call.args.slice(-2)).toEqual(["--tag", "beta"]);
        }
    });
});
