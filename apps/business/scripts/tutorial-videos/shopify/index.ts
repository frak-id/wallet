import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { hasFfmpeg, type Lang, loadTranslations, parseSize } from "../common";
import { type AppChannel, blockName, createAdmin, shopifyApp } from "./admin";
import { DEFAULT_PROFILE, openLoginChrome } from "./chrome";
import { recordShopify } from "./record";
import { shopifyScenarios } from "./scenarios";

const BUSINESS_DIR = resolve(import.meta.dirname, "../../..");
const SHOPIFY_DIR = resolve(BUSINESS_DIR, "../shopify");

const USAGE = `Records the Shopify setup of the Frak app on a real dev store, from the install screen to the end of the setup guide.

Usage: bun run videos:shopify --store <handle> --locale fr|en [options]
       bun run videos:shopify --login

  --store HANDLE    dev store, e.g. frak-dev-11 (required). Install + step 1 cannot be undone on a store
  --locale fr|en    language of the Shopify admin and of the app; the admin must already be in it (required)
  --from SEGMENT    re-record from this segment on, keeping the clips before it (default: all)
  --to SEGMENT      stop after this segment (default: the last)
  --reset           undo the store changes of the segments to record first, where the recorder can (theme steps)
  --app prod|dev    which Shopify app to install (default: prod)
  --scenario NAME   default: ${shopifyScenarios[0]?.name}
  --size WxH        video and viewport size (default: 1280x800)
  --profile DIR     Chrome profile holding the Shopify login (default: ${DEFAULT_PROFILE})
  --out DIR         output directory (default: scripts/tutorial-videos/out)
  --login           open plain Chrome on the profile to log in to Shopify by hand, then exit
  --list            list the scenarios and their segments`;

const { values } = parseArgs({
    options: {
        store: { type: "string" },
        locale: { type: "string" },
        from: { type: "string" },
        to: { type: "string" },
        reset: { type: "boolean", default: false },
        app: { type: "string", default: "prod" },
        scenario: { type: "string", default: shopifyScenarios[0]?.name },
        size: { type: "string", default: "1280x800" },
        profile: { type: "string", default: DEFAULT_PROFILE },
        out: { type: "string", default: join(import.meta.dirname, "../out") },
        login: { type: "boolean", default: false },
        list: { type: "boolean", default: false },
        help: { type: "boolean", short: "h", default: false },
    },
});

function fail(message: string): never {
    console.error(`${message}\n\n${USAGE}`);
    process.exit(2);
}

if (values.help) {
    console.log(USAGE);
    process.exit(0);
}
if (values.list) {
    for (const scenario of shopifyScenarios) {
        console.log(`${scenario.name}  ${scenario.description}`);
        for (const segment of scenario.segments) {
            console.log(`  ${segment.id.padEnd(8)} ${segment.description}`);
        }
    }
    process.exit(0);
}
if (values.login) {
    openLoginChrome(values.profile);
    console.log(
        `Chrome opened on ${values.profile}. Log in to Shopify there, then close Chrome completely before recording.`
    );
    process.exit(0);
}

if (!values.store) fail("--store is required");
if (values.locale !== "fr" && values.locale !== "en")
    fail("--locale takes fr or en");
const lang: Lang = values.locale;
const channel: AppChannel =
    values.app === "prod" || values.app === "dev"
        ? values.app
        : fail("--app takes prod or dev");
const scenario = shopifyScenarios.find((s) => s.name === values.scenario);
if (!scenario) fail(`Unknown scenario: ${values.scenario}`);
const size = parseSize(values.size, fail);
if (!hasFfmpeg()) fail("ffmpeg is required: it cuts and joins the clips");

const ok = await recordShopify({
    scenario,
    store: values.store,
    lang,
    shopifyApp: shopifyApp(SHOPIFY_DIR, channel),
    from: values.from,
    to: values.to,
    reset: values.reset,
    size,
    profile: values.profile,
    outDir: resolve(values.out),
    t: loadTranslations(join(SHOPIFY_DIR, "app/i18n/locales"), lang),
    admin: createAdmin(lang),
    block: (name) => blockName(SHOPIFY_DIR, name),
});
process.exit(ok ? 0 : 1);
