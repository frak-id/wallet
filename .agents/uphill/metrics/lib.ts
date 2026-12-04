/** What the metric scripts share: the metrics file, the builds they read, and the phone they emulate. */
import {
    appendFileSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    statSync,
    writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { CDPSession } from "@playwright/test";

export const root = join(import.meta.dir, "../../..");

const out = process.env.UPHILL_METRICS;
if (!out) throw new Error("UPHILL_METRICS is not set");
export const write = (line: string) => appendFileSync(out, `${line}\n`);
export const quote = (s: string) =>
    `"${s.replace(/["\\]/g, "\\$&").replace(/\s+/g, " ").slice(0, 300)}"`;

// STAGE=dev builds what deploys build: without a stage, analytics drops out of the bundles.
const stage = process.env.STAGE ?? "dev";

export function run(cmd: string[], cwd = root) {
    const proc = Bun.spawnSync(cmd, {
        cwd,
        env: { ...process.env, STAGE: stage },
        stdout: "ignore",
        stderr: "pipe",
    });
    if (proc.exitCode !== 0) {
        console.error(proc.stderr.toString());
        throw new Error(`${cmd.join(" ")} exited ${proc.exitCode}`);
    }
}

const BUILDS = {
    sdk: {
        cmd: ["bun", "run", "build:sdk"],
        cwd: ".",
        outputs: [
            "packages/rpc/dist",
            "sdk/core/dist",
            "sdk/core/cdn",
            "sdk/react/dist",
            "sdk/components/dist",
            "sdk/components/cdn",
            "sdk/legacy/dist",
        ],
    },
    listener: {
        cmd: ["bun", "run", "build"],
        cwd: "apps/listener",
        outputs: ["apps/listener/dist"],
    },
    wallet: {
        cmd: ["bun", "run", "build"],
        cwd: "apps/wallet",
        outputs: ["apps/wallet/dist"],
    },
    business: {
        cmd: ["bun", "run", "build"],
        cwd: "apps/business",
        outputs: ["apps/business/dist"],
    },
};

const git = (...args: string[]) =>
    Bun.spawnSync(["git", ...args], { cwd: root }).stdout;

function sourceState() {
    const hash = new Bun.CryptoHasher("sha256");
    hash.update(stage);
    hash.update(git("rev-parse", "HEAD"));
    hash.update(git("diff", "HEAD", "--binary"));
    const untracked = git("ls-files", "-z", "--others", "--exclude-standard");
    for (const file of untracked.toString().split("\0").filter(Boolean)) {
        const { mtimeMs, size } = statSync(join(root, file));
        hash.update(`${file}\0${mtimeMs}\0${size}\0`);
    }
    return hash.digest("hex");
}

function newestFile(dir: string): number {
    let newest = 0;
    for (const entry of readdirSync(dir, {
        withFileTypes: true,
        recursive: true,
    })) {
        if (!entry.isFile()) continue;
        newest = Math.max(
            newest,
            statSync(join(entry.parentPath, entry.name)).mtimeMs
        );
    }
    return newest;
}

/**
 * Builds each step unless this source state already built it. Uphill reruns a script for each
 * round of a varying metric and runs every category in turn, so without this the SDK built up
 * to twenty times a run. A stamp is stale once any output is newer, as after a manual build.
 */
export function build(...steps: (keyof typeof BUILDS)[]) {
    if (process.env.UPHILL_SKIP_BUILD) return;
    const state = sourceState();
    const stamps = join(root, ".uphill/builds");
    mkdirSync(stamps, { recursive: true });
    for (const step of steps) {
        const { cmd, cwd, outputs } = BUILDS[step];
        const stamp = join(stamps, step);
        const fresh =
            existsSync(stamp) &&
            readFileSync(stamp, "utf8") === state &&
            outputs.every((dir) => existsSync(join(root, dir))) &&
            Math.max(...outputs.map((dir) => newestFile(join(root, dir)))) <=
                statSync(stamp).mtimeMs;
        if (fresh) continue;
        run(cmd, join(root, cwd));
        writeFileSync(stamp, state);
    }
}

// Lighthouse's mobile throttling: 4x CPU, 150 ms RTT, 1.6 Mbps down.
export const CONDITIONS = {
    desktop: { cpu: 1, network: null },
    mobile: {
        cpu: 4,
        network: {
            latency: 150,
            downloadThroughput: 200_000,
            uploadThroughput: 84_000,
        },
    },
} as const;

export async function throttle(
    cdp: CDPSession,
    { cpu, network }: (typeof CONDITIONS)[keyof typeof CONDITIONS]
) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    if (!network) return;
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        ...network,
    });
}

/** Page-side source that adds each long task's time past 50 ms to `target`, as Total Blocking Time does. */
export const sumLongTasks = (target: string) =>
    `new PerformanceObserver((l) => { for (const e of l.getEntries()) ${target} += Math.max(0, e.duration - 50); }).observe({ type: "longtask", buffered: true });`;
