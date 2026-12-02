import { spawn } from "node:child_process";
import { createServer } from "node:net";

const READY_TIMEOUT_MS = 120_000;

export type DevServer = { url: string; stop: () => Promise<void> };

function freePort(): Promise<number> {
    return new Promise((resolve, reject) => {
        const server = createServer();
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
            const address = server.address();
            const port =
                typeof address === "object" && address ? address.port : 0;
            server.close(() => resolve(port));
        });
    });
}

async function answers(url: string): Promise<boolean> {
    try {
        return (await fetch(url)).ok;
    } catch {
        return false;
    }
}

/** Starts `vite dev` for apps/business on a free port; `stop()` kills its whole process group. */
export async function startDevServer(appDir: string): Promise<DevServer> {
    const port = await freePort();
    const url = `http://127.0.0.1:${port}`;
    const child = spawn(
        "bun",
        [
            "x",
            "vite",
            "dev",
            "--host",
            "127.0.0.1",
            "--port",
            `${port}`,
            "--strictPort",
        ],
        { cwd: appDir, detached: true, stdio: ["ignore", "pipe", "pipe"] }
    );
    const output: string[] = [];
    const keep = (chunk: Buffer) => output.push(chunk.toString());
    child.stdout?.on("data", keep);
    child.stderr?.on("data", keep);
    const exited = new Promise<void>((resolve) =>
        child.once("exit", () => resolve())
    );

    const terminate = async () => {
        if (child.exitCode !== null || !child.pid) return;
        process.kill(-child.pid, "SIGTERM");
        const killed = await Promise.race([
            exited.then(() => true),
            new Promise<boolean>((resolve) =>
                setTimeout(() => resolve(false), 5000)
            ),
        ]);
        if (!killed) process.kill(-child.pid, "SIGKILL");
    };
    // Ctrl-C and the normal exit path both stop the server: a second kill on the dead group fails with EPERM.
    let stopping: Promise<void> | undefined;
    const stop = () => {
        stopping ??= terminate();
        return stopping;
    };

    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (!(await answers(url))) {
        if (child.exitCode !== null || Date.now() > deadline) {
            await stop();
            throw new Error(
                `vite dev did not come up on ${url}:\n${output.join("").slice(-2000)}`
            );
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return { url, stop };
}
