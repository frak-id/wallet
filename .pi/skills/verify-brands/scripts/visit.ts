import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser, Page } from "@playwright/test";
import { sleep } from "../../measure-sdk-startup/scripts/harness.ts";
import { type Arm, WALLET_HOST } from "./arm.ts";
import { type Brand, USER_AGENT } from "./brands.ts";
import { type Guard, newLog, type VisitLog } from "./guard.ts";
import {
    elementBox,
    type FrakElement,
    hideOverlaps,
    probeElements,
    restoreOverlaps,
    showsReward,
} from "./probe.ts";

const FRAK_TEXT = /frak/i;
const FRAK_URL = /frak\.id|@frak-labs|frak-labs\.com/;
const MAX_ELEMENT_SHOTS = 8;

export type Err = { text: string; url?: string; guardInduced: boolean };
export type Share = {
    tried: boolean;
    clickMode?: string;
    sharingCopy: boolean;
    dialogText?: string;
};
export type Visit = {
    brand: string;
    arm: string;
    run: number;
    url: string;
    dir: string;
    status: "ok" | "no-frak" | "share-failed" | "failed";
    reasons: string[];
    elements: Omit<FrakElement, "html">[];
    htmlSha: Record<string, string>;
    screenshots: string[];
    rewardShown: boolean;
    injected: boolean;
    share: Share;
    frakErrors: Err[];
    merchantErrors: Err[];
    log: VisitLog;
};
export type Session = {
    browser: Browser;
    guard: Guard;
    evidence: string;
    injectShare: boolean;
};

const hasShareButton = (els: FrakElement[]) =>
    els.some((e) => e.tag === "frak-button-share" && e.visible);

function collectErrors(page: Page, log: VisitLog) {
    const frakErrors: Err[] = [];
    const merchantErrors: Err[] = [];
    const guardLines = () => [
        ...log.blockedAnalytics,
        ...log.abortedWrites.map((w) => `${w.method} ${w.url}`),
    ];
    const add = (text: string, url: string | undefined, stack = "") => {
        const guardInduced =
            /ERR_BLOCKED_BY_CLIENT/.test(text) ||
            (!!url && guardLines().some((l) => l.endsWith(url)));
        const mine =
            FRAK_URL.test(url ?? "") ||
            FRAK_URL.test(stack) ||
            FRAK_TEXT.test(text);
        (mine ? frakErrors : merchantErrors).push({
            text,
            url: url?.slice(0, 160),
            guardInduced,
        });
    };
    page.on("console", (m) => {
        if (m.type() === "error") add(m.text().slice(0, 300), m.location().url);
    });
    page.on("pageerror", (err) => {
        const stack = err.stack ?? "";
        add(
            err.message.slice(0, 300),
            stack.match(/https?:\/\/\S+/)?.[0],
            stack
        );
    });
    return { frakErrors, merchantErrors };
}

const NO_ELEMENT_TIMEOUT_MS = 14_000; // Frak was asked for something
const NO_FRAK_REQUEST_TIMEOUT_MS = 7_000;

async function waitForFrak(page: Page, guard: Guard, log: VisitLog) {
    let elements: FrakElement[] = [];
    const start = Date.now();
    let rewardAt = 0;
    while (Date.now() - start < 35_000 && !guard.stop) {
        elements = await probeElements(page, false).catch(() => elements);
        const asked = log.frakRequests.length > 0;
        const giveUpAfter = asked
            ? NO_ELEMENT_TIMEOUT_MS
            : NO_FRAK_REQUEST_TIMEOUT_MS;
        if (!elements.length && Date.now() - start > giveUpAfter) break;
        if (elements.some((e) => e.visible && e.reward)) {
            rewardAt ||= Date.now();
            if (Date.now() - rewardAt > 1500) break;
        }
        await sleep(500);
    }
    return probeElements(page).catch(() => elements);
}

async function injectShareButton(page: Page, guard: Guard) {
    await page.evaluate(() => {
        const host = document.createElement("div");
        host.style.cssText =
            "position:fixed;left:16px;bottom:16px;z-index:2147483000;background:#fff;padding:8px";
        const el = document.createElement("frak-button-share");
        el.setAttribute("data-injected-by-brand-check", "1");
        host.append(el);
        document.body.append(host);
    });
    let elements: FrakElement[] = [];
    const start = Date.now();
    while (Date.now() - start < 20_000 && !guard.stop) {
        elements = await probeElements(page, false).catch(() => elements);
        if (
            elements.some(
                (e) => e.tag === "frak-button-share" && e.visible && e.reward
            )
        )
            break;
        await sleep(500);
    }
    return probeElements(page).catch(() => elements);
}

async function shootElements(
    page: Page,
    elements: FrakElement[],
    dir: string,
    reasons: string[]
) {
    const shots: string[] = [];
    for (const el of elements.filter((e) => e.visible)) {
        if (shots.length >= MAX_ELEMENT_SHOTS) break;
        const name = `el-${el.tag}-${el.index}`;
        writeFileSync(join(dir, `${name}.html`), el.html);
        try {
            const box = await elementBox(page, el.tag, el.index);
            if (!box) {
                reasons.push(`screenshot ${name}: no box`);
                continue;
            }
            const covered = await hideOverlaps(page, el.tag, el.index, box);
            await sleep(150);
            await page.screenshot({
                path: join(dir, `${name}.png`),
                clip: box,
                timeout: 8_000,
            });
            await restoreOverlaps(page);
            if (covered)
                reasons.push(`note: ${covered} overlay(s) hidden for ${name}`);
            shots.push(`${name}.png`);
        } catch (e) {
            reasons.push(
                `screenshot ${name}: ${(e as Error).message.split("\n")[0]}`
            );
        }
    }
    return shots;
}

const listenerFrames = (page: Page) =>
    page.frames().filter((f) => {
        try {
            const u = new URL(f.url());
            return (
                u.hostname === WALLET_HOST && u.pathname.startsWith("/listener")
            );
        } catch {
            return false;
        }
    });

async function clickShare(page: Page, guard: Guard, dir: string) {
    const share: Share = { tried: true, sharingCopy: false };
    const shots: string[] = [];
    const button = page.locator("frak-button-share button").first();
    await button.scrollIntoViewIfNeeded({ timeout: 4_000 }).catch(() => {});
    try {
        await button.click({ timeout: 5_000 });
        share.clickMode = "click";
    } catch {
        // A cookie banner covers it: click the Frak button itself, never the overlay.
        await button.dispatchEvent("click").catch(() => {});
        share.clickMode = "dispatchEvent";
    }
    const start = Date.now();
    while (Date.now() - start < 25_000 && !share.sharingCopy && !guard.stop) {
        for (const f of listenerFrames(page))
            if (
                await f
                    .locator('[data-testid="sharing-copy"]')
                    .isVisible()
                    .catch(() => false)
            )
                share.sharingCopy = true;
        if (!share.sharingCopy) await sleep(300);
    }
    if (!share.sharingCopy) {
        await page
            .screenshot({ path: join(dir, "after-click.png") })
            .catch(() => {});
        return { share, shots };
    }
    await sleep(600);
    for (const f of listenerFrames(page)) {
        const text = await f
            .locator('[role="dialog"]')
            .first()
            // biome-ignore lint/performance/useDomNodeTextContent: Playwright's innerText, the rendered text
            .innerText({ timeout: 1500 })
            .catch(() => "");
        if (text) share.dialogText = text.replace(/\s+/g, " ").slice(0, 400);
    }
    await page.screenshot({ path: join(dir, "sharing.png") }).catch(() => {});
    shots.push("sharing.png");
    return { share, shots };
}

function verdict(
    arm: Arm,
    log: VisitLog,
    seen: {
        frak: boolean;
        listenerIframe: boolean;
        shareHost: boolean;
        shareButton: boolean;
    },
    share: Share,
    stop: string | null
) {
    const reasons: string[] = [];
    let status: Visit["status"] = seen.frak ? "ok" : "no-frak";
    const fail = (why: string) => {
        status = "failed";
        reasons.push(why);
    };
    for (const m of new Set(log.missing)) fail(`arm lacks ${m}`);
    const fromArm = (dir: string, except = "\0") =>
        log.servedLocal.some(
            (s) => s.source.includes(dir) && !s.source.endsWith(except)
        );
    if (seen.frak && arm.cdn && !fromArm(arm.cdn.dir))
        fail("sdk swap not proven: no SDK file was served from the arm");
    // index.html alone does not prove the swap: require one listener script served from the arm.
    if (
        seen.listenerIframe &&
        arm.listener &&
        !fromArm(arm.listener.dir, "/index.html")
    )
        fail(
            "listener swap not proven: the listener iframe loaded but none of its scripts came from the arm"
        );
    if (seen.frak && seen.shareHost && !seen.shareButton)
        fail("frak-button-share rendered no inner button after the wait");
    if (status === "ok" && share.tried && !share.sharingCopy)
        status = "share-failed";
    if (stop) fail(`stopped: ${stop}`);
    return { status, reasons };
}

export async function visit(
    s: Session,
    arm: Arm,
    brand: Brand,
    run: number
): Promise<Visit> {
    const dir = join(s.evidence, brand.slug, arm.name, `run${run}`);
    mkdirSync(dir, { recursive: true });
    const log = newLog();
    const ctx = await s.browser.newContext({
        userAgent: USER_AGENT,
        locale: "fr-FR",
        serviceWorkers: "block",
        viewport: { width: 1280, height: 900 },
    });
    await s.guard.install(ctx, arm, log, `${brand.slug}/${arm.name}#${run}`);
    const page = await ctx.newPage();
    const errors = collectErrors(page, log);
    page.on("dialog", (d) => d.dismiss().catch(() => {}));

    const reasons: string[] = [];
    let elements: FrakElement[] = [];
    let injected = false;
    let listenerIframe = false;
    let pageLoadsFrak = false;
    let shareButton = false;
    let share: Share = { tried: false, sharingCopy: false };
    const screenshots: string[] = [];
    try {
        await page.goto(brand.url, {
            waitUntil: "domcontentloaded",
            timeout: 45_000,
        });
        await page
            .waitForLoadState("load", { timeout: 25_000 })
            .catch(() => {});
        elements = await waitForFrak(page, s.guard, log);
        // Before the injection: an injected element must not make a no-Frak page a Frak page.
        pageLoadsFrak = log.frakRequests.length > 0 || elements.length > 0;
        if (s.injectShare && !hasShareButton(elements) && !s.guard.stop) {
            injected = true;
            elements = await injectShareButton(page, s.guard);
        }
        listenerIframe = await page
            .evaluate(() => !!document.querySelector("iframe#frak-wallet"))
            .catch(() => false);
        await page.screenshot({ path: join(dir, "page.png") }).catch(() => {});
        screenshots.push(
            ...(await shootElements(page, elements, dir, reasons))
        );
        shareButton =
            (await page
                .locator("frak-button-share button")
                .count()
                .catch(() => 0)) > 0;
        if (!s.guard.stop && shareButton) {
            const clicked = await clickShare(page, s.guard, dir);
            share = clicked.share;
            screenshots.push(...clicked.shots);
        }
    } catch (e) {
        reasons.push(`visit: ${(e as Error).message.split("\n")[0]}`);
    }

    const v = verdict(
        arm,
        log,
        {
            frak: pageLoadsFrak || log.frakRequests.length > 0,
            listenerIframe,
            shareHost: elements.some((e) => e.tag === "frak-button-share"),
            shareButton,
        },
        share,
        s.guard.stop
    );
    await ctx.close();
    const result: Visit = {
        brand: brand.slug,
        arm: arm.name,
        run,
        url: brand.url,
        dir: dir.slice(s.evidence.length + 1),
        status: v.status,
        reasons: [...reasons, ...v.reasons],
        elements: elements.map(({ html: _html, ...e }) => e),
        htmlSha: Object.fromEntries(
            elements.map((e) => [
                `${e.tag}#${e.index}`,
                new Bun.CryptoHasher("sha256")
                    .update(e.html)
                    .digest("hex")
                    .slice(0, 12),
            ])
        ),
        screenshots,
        rewardShown: elements.some((e) => e.visible && showsReward(e.text)),
        injected,
        share,
        ...errors,
        log,
    };
    writeFileSync(join(dir, "visit.json"), JSON.stringify(result, null, 2));
    return result;
}
