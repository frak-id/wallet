import { brotliDecompressSync } from "node:zlib";
import {
    type CdnAnswer,
    type CdnBuild,
    readCdnBuild,
    serveCdn,
} from "../../../../sdk/components/scripts/cdnRoutes.ts";
import { die } from "../../measure-sdk-startup/scripts/harness.ts";
import {
    type ListenerFiles,
    readListenerBuild,
    serveListener,
} from "../../measure-sdk-startup/scripts/listenerArm.ts";

export const WALLET_HOST = "wallet.frak.id";
const PROD_BACKEND = "https://backend.frak.id";
const LISTENER_ROOT = "/listener";

export type Arm = {
    name: string;
    cdn?: CdnBuild;
    listener?: { dir: string; files: ListenerFiles };
};

export async function parseArm(spec: string): Promise<Arm> {
    const eq = spec.indexOf("=");
    if (eq <= 0)
        die(
            `bad --arm ${spec}: want name=real or name=<cdn dir>[+<listener dir>]`
        );
    const [cdnDir = "real", listenerDir = "real"] = spec
        .slice(eq + 1)
        .split("+");
    const arm: Arm = { name: spec.slice(0, eq) };
    if (cdnDir !== "real") {
        try {
            arm.cdn = readCdnBuild(cdnDir);
        } catch (e) {
            die((e as Error).message);
        }
    }
    if (listenerDir !== "real")
        arm.listener = {
            dir: listenerDir,
            files: await readListenerBuild(listenerDir, PROD_BACKEND),
        };
    return arm;
}

export function serveArm(arm: Arm, url: URL): CdnAnswer | undefined {
    const sdk = arm.cdn && serveCdn(arm.cdn, url);
    if (sdk) return sdk;
    const { pathname } = url;
    if (
        !arm.listener ||
        url.hostname !== WALLET_HOST ||
        !/^\/listener(\/|$)/.test(pathname)
    )
        return undefined;
    const reply = serveListener(arm.listener.files, pathname);
    if (!reply)
        return {
            kind: "missing",
            reason: `${url.hostname}${pathname}: not in ${arm.listener.dir}`,
        };
    // route.fulfill hands Chromium the bytes as they are, so listenerArm's Brotli bodies are decoded here.
    const { "content-encoding": _encoding, ...headers } = reply.headers;
    return {
        kind: "file",
        headers,
        body: brotliDecompressSync(reply.body),
        source: `${arm.listener.dir}${pathname.slice(LISTENER_ROOT.length) || "/index.html"}`,
    };
}
