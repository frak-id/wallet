/** What run.ts and compare.ts must do the same way: stay read-only, build the page, time the button. */
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

export type StageHosts = { sdk: string; wallet: string; backend: string };

export const repo = resolve(join(import.meta.dir, "../../../.."));
export const { chromium } = createRequire(
    join(repo, "apps/wallet/package.json")
)("@playwright/test") as typeof import("@playwright/test");

const runningSkill = basename(resolve(process.argv[1] ?? ".", "../.."));

export function die(msg: string): never {
    console.error(`${runningSkill}: ${msg}`);
    process.exit(2);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// The backend answers 429 past 60 requests a minute per IP on /user/merchant/*.
export const MERCHANT_CALLS_PER_MIN = 34;

/** A sliding minute of `/user/merchant/*` calls: `wait` returns once one more fits. */
export function merchantWindow() {
    const calls: number[] = [];
    return {
        record: () => void calls.push(Date.now()),
        async wait() {
            while (
                calls.filter((t) => t > Date.now() - 60_000).length >=
                MERCHANT_CALLS_PER_MIN
            )
                await sleep(2000);
        },
    };
}

/** Feed it every request and response; `abortReason` is set on a backend write or a 429. */
export function readOnlyGuard(backend: string) {
    const merchantCalls = merchantWindow();
    const guard = {
        abortReason: null as string | null,
        pace: merchantCalls.wait,
        // Fires once the request is sent: it cannot block a write, only stop the run right after one.
        onRequest(url: URL, method: string) {
            if (url.origin !== backend) return;
            if (url.pathname.startsWith("/user/merchant/"))
                merchantCalls.record();
            if (!SAFE_METHODS.has(method))
                guard.abortReason = `backend write ${method} ${url.pathname}, the run must stay read-only`;
        },
        onResponse(url: URL, status: number | undefined) {
            if (url.origin === backend && status === 429)
                guard.abortReason = `HTTP 429 on ${url.pathname}`;
        },
        async assertMerchant(merchant: string, stage: string): Promise<string> {
            merchantCalls.record();
            const res = await fetch(
                `${backend}/user/merchant/resolve?domain=${merchant}`
            );
            if (!res.ok)
                die(
                    `${merchant} does not resolve on ${stage}: HTTP ${res.status}`
                );
            const { allowedDomains = [], merchantId } = (await res.json()) as {
                allowedDomains?: string[];
                merchantId?: unknown;
            };
            if (!allowedDomains.includes(merchant))
                die(
                    `${merchant} is not in its allowedDomains (${allowedDomains}), so the listener would refuse the page`
                );
            if (typeof merchantId !== "string" || !merchantId)
                die(`${merchant} resolves without a merchantId on ${stage}`);
            return merchantId;
        },
    };
    return guard;
}

export function evidenceDir(override: string | undefined, name: string) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const base = join(repo, ".pi/verify-evidence");
    const dir = resolve(override ?? join(base, `${stamp}-${name}`));
    if (existsSync(dir)) die(`evidence dir exists: ${dir}`);
    mkdirSync(dir, { recursive: true });
    if (existsSync(base)) writeFileSync(join(base, ".gitignore"), "*\n");
    return dir;
}

/**
 * A one-day self-signed certificate for `names`, in a temp dir the caller removes.
 * Pass `chromeArg` at launch: with `ignoreHTTPSErrors` alone Chrome drops the first
 * connection to each origin, preconnects included, and retries.
 */
export function selfSignedCert(names: string[]) {
    const dir = mkdtempSync(join(tmpdir(), "sdk-startup-cert-"));
    const key = join(dir, "key.pem");
    const cert = join(dir, "cert.pem");
    const openssl = Bun.spawnSync([
        ...["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes"],
        ...["-days", "1", "-keyout", key, "-out", cert],
        ...["-subj", `/CN=${names[0]}`, "-addext"],
        `subjectAltName=${names.map((n) => `DNS:${n}`).join(",")}`,
    ]);
    if (openssl.exitCode !== 0) die(`openssl: ${openssl.stderr.toString()}`);
    const spki = Bun.spawnSync([
        "sh",
        "-c",
        `openssl x509 -in "${cert}" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`,
    ]);
    if (spki.exitCode !== 0) die(`openssl spki: ${spki.stderr.toString()}`);
    const chromeArg = `--ignore-certificate-errors-spki-list=${spki.stdout.toString().trim()}`;
    return { dir, key, cert, chromeArg };
}

// The parseArgs options merchantPage reads; run.ts and compare.ts both take them.
export const PAGE_OPTIONS = {
    "no-page-merchant-id": { type: "boolean", default: false },
} as const;

// The theme block's shape (listener.liquid): head hints, the SDK pointer, FrakSetup, one share button.
// It carries the merchant id as the theme block does (metadata + sessionStorage) unless --no-page-merchant-id.
export const merchantPage = (
    hosts: StageHosts,
    name: string,
    pageMerchantId: string,
    opts: { "no-page-merchant-id"?: boolean }
) => {
    const merchantId = opts["no-page-merchant-id"] ? undefined : pageMerchantId;
    return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>
<link rel="dns-prefetch" href="${hosts.sdk}"><link rel="preconnect" href="${hosts.sdk}">
<link rel="dns-prefetch" href="https://cdn.jsdelivr.net"><link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="dns-prefetch" href="${hosts.wallet}"><link rel="preconnect" href="${hosts.wallet}">
<link rel="dns-prefetch" href="${hosts.backend}"><link rel="preconnect" href="${hosts.backend}" crossorigin>
<link rel="modulepreload" href="${hosts.sdk}/loader.js">
<script src="${hosts.sdk}/components.js" defer></script>
<script>window.FrakSetup = { config: {
  env: { wallet: "${hosts.wallet}", backend: "${hosts.backend}" },
  metadata: { name: "${name}"${merchantId ? `, merchantId: "${merchantId}"` : ""} },
  domain: window.location.host,
  waitForBackendConfig: false,
  rewardReminder: { enabled: true },
} };${
        merchantId
            ? `
try { sessionStorage.setItem("frak-merchant-id", "${merchantId}"); } catch (e) {}`
            : ""
    }</script></head><body><main><h1>Produit</h1><frak-button-share></frak-button-share></main></body></html>`;
};

// Page-side JS: marks "button" once it has a width, then "reward" once its text holds a digit.
// The default text holds {REWARD}; the amount ("5 €") replaces it once getMerchantInformation answers.
export const SHARE_BUTTON_POLL = `const pollShareButton = (mark) => {
  const poll = () => {
    const el = document.querySelector("frak-button-share");
    const b = el && (el.querySelector("button") || (el.shadowRoot && el.shadowRoot.querySelector("button")));
    if (b && b.getBoundingClientRect().width > 0) {
      mark("button");
      if (/\\d/.test(b.textContent)) return mark("reward");
    }
    requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
};`;
