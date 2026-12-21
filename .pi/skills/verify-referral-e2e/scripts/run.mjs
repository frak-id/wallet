import {
    appendFileSync,
    chmodSync,
    existsSync,
    readFileSync,
    writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { loadStore, personaFile, refusal } from "./lib.mjs";

const {
    REPO_DIR,
    EVIDENCE_DIR,
    VERIFY_REAL_AUTH,
    PERSONA_DIR,
    FLOW,
    STORE,
    PERSONA,
    FROM,
    LINK,
    VERIFY_HEADED,
} = process.env;
if (
    !REPO_DIR ||
    !EVIDENCE_DIR ||
    !VERIFY_REAL_AUTH ||
    !PERSONA_DIR ||
    !FLOW ||
    !STORE
) {
    console.error("run.mjs is started by verify-referral.sh flow");
    process.exit(2);
}

const here = dirname(new URL(import.meta.url).pathname);
const out = (name) => join(EVIDENCE_DIR, name);
const log = (file, line) => appendFileSync(out(file), `${line}\n`);
const ledgerFile = join(dirname(EVIDENCE_DIR), "ledger.jsonl");
const PROD_HOSTS = new Set(["wallet.frak.id", "backend.frak.id"]);

const KINDS = {
    order: "orders",
    rewardCode: "rewardCodes",
    walletAddress: "walletAddresses",
    shareLink: "shareLinks",
    sharingLink: "sharingLinks",
};
const result = {
    flow: FLOW,
    store: STORE,
    persona: null,
    status: "running",
    inputs: { from: FROM || null, link: LINK || null },
    created: Object.fromEntries(Object.values(KINDS).map((key) => [key, []])),
    observed: {},
};
const save = () =>
    writeFileSync(out("result.json"), `${JSON.stringify(result, null, 2)}\n`);

function setup() {
    const store = loadStore(STORE);
    const flowFile = join(here, "../flows", `${FLOW}.mjs`);
    if (!existsSync(flowFile)) throw refusal(`no flow "${FLOW}"`);
    if (PERSONA && !/^[a-z0-9][a-z0-9-]*$/.test(PERSONA))
        throw refusal(
            `persona "${PERSONA}" must be lowercase letters, digits and dashes`
        );
    const from = FROM
        ? JSON.parse(readFileSync(join(resolve(FROM), "result.json"), "utf8"))
        : null;
    return { store, flowFile, from };
}

let setupResult;
try {
    setupResult = setup();
} catch (error) {
    console.error(`verify-referral: ${error.message}`);
    process.exit(error.refusal ? 2 : 1);
}
const { store, flowFile, from } = setupResult;
const flowModule = await import(pathToFileURL(flowFile).href);
const { meta } = flowModule;
if (meta.unlocksStore && !process.env.FRAK_E2E_STORE_PASSWORD) {
    console.error(
        `verify-referral: ${FLOW} opens the storefront; set FRAK_E2E_STORE_PASSWORD`
    );
    process.exit(2);
}

const stamp = basename(EVIDENCE_DIR).slice(0, 15).replace(/\D/g, "");
result.persona =
    PERSONA ||
    (meta.personaFromRun && from?.persona) ||
    (meta.persona === "new" ? `claimant-${stamp}` : meta.persona);
result.store = store.key;

const credential = personaFile(PERSONA_DIR, store.key, result.persona);

const require = createRequire(join(REPO_DIR, "apps/wallet/package.json"));
const playwright = require("@playwright/test");
const browser = await playwright.chromium.launch({
    headless: VERIFY_HEADED !== "1",
});
const context = await browser.newContext({
    ...playwright.devices[meta.device],
    locale: "en-US",
    baseURL: store.wallet,
    permissions: ["clipboard-read", "clipboard-write"],
});
await context.route(
    (url) => PROD_HOSTS.has(url.hostname),
    (route) => route.abort("blockedbyclient")
);
const page = await context.newPage();

const interesting = (url) =>
    /frak\.id|frak-labs/.test(url) || url.includes(store.domain);
page.on("console", (m) => log("console.log", `[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => log("console.log", `[pageerror] ${e.message}`));
page.on("requestfinished", async (r) => {
    if (interesting(r.url()))
        log(
            "network.log",
            `${(await r.response())?.status() ?? "-"} ${r.method()} ${r.url()}`
        );
});
page.on("requestfailed", (r) =>
    log(
        "network.log",
        `FAILED(${r.failure()?.errorText}) ${r.method()} ${r.url()}`
    )
);

const { MockedWebAuthNHelper, AuthPage } = await import(
    pathToFileURL(VERIFY_REAL_AUTH).href
);
const passkey = new MockedWebAuthNHelper(page);
passkey.authenticatorFile = credential;
await passkey.setup();
chmodSync(credential, 0o600);

let n = 0;
async function step(label, target = page, { full = false } = {}) {
    const base = `${String(++n).padStart(2, "0")}-${label}`;
    const tab =
        typeof target.screenshot === "function" ? target : target.page();
    await tab.screenshot({ path: out(`${base}.png`), fullPage: full });
    writeFileSync(
        out(`${base}.aria.yml`),
        await target
            .locator("body")
            .ariaSnapshot()
            .catch((e) => `unavailable: ${e.message}`)
    );
    log("steps.log", `${base} ${target.url()}`);
}

function record(kind, value) {
    result.created[KINDS[kind]].push(value);
    appendFileSync(
        ledgerFile,
        `${JSON.stringify({ at: new Date().toISOString(), flow: FLOW, store: store.key, persona: result.persona, run: basename(EVIDENCE_DIR), kind, value })}\n`
    );
    save();
}

const ctx = {
    page,
    context,
    store,
    passkey,
    AuthPage,
    step,
    record,
    from,
    persona: result.persona,
    link: LINK || null,
    freshPersona: passkey.isFreshCredential,
    observe: (key, value) => {
        result.observed[key] = value;
        save();
    },
};

save();
let code = 0;
try {
    await flowModule.default(ctx);
    result.status = "pass";
} catch (error) {
    code = 1;
    result.status = "fail";
    result.failure = error?.stack ?? String(error);
    await page
        .screenshot({ path: out("FAIL.png"), fullPage: true })
        .catch(() => {});
    writeFileSync(
        out("FAIL.aria.yml"),
        await page
            .locator("body")
            .ariaSnapshot()
            .catch(() => "")
    );
} finally {
    save();
    await browser.close();
}
console.log(
    `${result.status.toUpperCase()} ${FLOW} ${store.key} as ${result.persona}${result.failure ? `\n${result.failure.split("\n")[0]}` : ""}`
);
process.exit(code);
