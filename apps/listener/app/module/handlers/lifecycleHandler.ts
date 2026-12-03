import type { FrakLifecycleEvent, MerchantReward } from "@frak-labs/core-sdk";
import { decompressJsonFromB64 } from "@frak-labs/core-sdk";
import type {
    LifecycleHandler,
    RpcRequestContext,
} from "@frak-labs/frame-connector";
import {
    setHostAnonymousId,
    setHostSessionId,
    trackEvent,
    updateGlobalProperties,
} from "@frak-labs/wallet-shared/common/analytics";
import { authenticatedBackendApi } from "@frak-labs/wallet-shared/common/api/backendClient";
import { estimatedRewardsQueryOptions } from "@frak-labs/wallet-shared/common/hook/useEstimatedReward";
import { emitLifecycleEvent } from "@frak-labs/wallet-shared/common/utils/lifecycleEvents";
import { clientIdStore } from "@frak-labs/wallet-shared/stores/clientIdStore";
import type { SdkSession, Session } from "@frak-labs/wallet-shared/types";
import {
    enqueueI18nOverride,
    enqueueLanguageChange,
} from "@/i18nOverrideQueue";
import {
    iframeClientId,
    resolvingContextStore,
} from "@/module/stores/resolvingContextStore";
import type { ResolvedSdkConfig } from "@/module/stores/types";
import { restoreBackupData } from "@/module/utils/backup";
import { extractDomain } from "@/module/utils/extractDomain";
import { ensureHydrated, queryClient } from "@/queryClient";
import { processSsoCompletion } from "./ssoHandler";

/**
 * Client lifecycle handler for the RPC listener.
 *
 * Heartbeats trigger an `emitConnected()` — this is the fallback discovery
 * path for the SDK (the primary push path is the `emitConnected()` call in the
 * React effect on mount). Both paths emit the same idempotent
 * `iframeLifecycle: "connected"` event.
 */
export const clientLifecycleHandler: LifecycleHandler<
    FrakLifecycleEvent
> = async (messageEvent, context) => {
    if (!("clientLifecycle" in messageEvent)) return;
    const { clientLifecycle: event, data } = messageEvent;

    switch (event) {
        case "modal-css": {
            applyModalCss(data.cssLink);
            return;
        }

        case "modal-i18n": {
            const override = data.i18n;
            if (
                !override ||
                typeof override !== "object" ||
                Object.keys(override).length === 0
            ) {
                return;
            }
            // Queue the override — it'll either apply immediately if the
            // UI runtime is mounted, or wait until `mountUiRuntime` drains
            // the queue. Keeps i18next out of the eager bundle.
            enqueueI18nOverride(override);
            return;
        }

        case "restore-backup": {
            await handleRestoreBackup(data.backup, context);
            return;
        }

        case "heartbeat": {
            // Fallback discovery path: SDK is polling until it hears back.
            emitConnected();
            return;
        }

        case "resolved-config": {
            await handleResolvedConfig(data, context);
            return;
        }

        case "merchant-rewards": {
            await seedEstimatedRewards(data);
            return;
        }

        case "sso-redirect-complete": {
            await handleSsoRedirectComplete(data);
            return;
        }
    }
};

/**
 * Emit the "connected" lifecycle event so the SDK knows we're alive.
 * Context is established later by the resolved-config lifecycle message.
 */
export function emitConnected(): void {
    if (typeof window === "undefined") return;
    emitLifecycleEvent({ iframeLifecycle: "connected" }, { targetOrigin: "*" });
}

async function handleRestoreBackup(
    backup: string,
    context: RpcRequestContext
): Promise<void> {
    const domain = extractDomain(context.origin);
    if (!domain) {
        console.warn(
            "Can't restore backup: unable to extract domain from origin"
        );
        return;
    }
    await restoreBackupData({ backup, domain });
}

const BACKEND_CSS_STYLE_ID = "frak-backend-css";
const MODAL_CSS_LINK_ID = "frak-modal-css";

/**
 * Validate a merchant-supplied stylesheet URL before injecting it as a
 * `<link>`. The link rides in on an unauthenticated `modal-css` message, so
 * it's constrained to an absolute `https:` URL ending in `.css` — rejects
 * `javascript:`, `data:`, `http:`, and protocol-relative vectors.
 */
function isSafeCssLink(cssLink: unknown): cssLink is string {
    if (typeof cssLink !== "string") return false;
    try {
        const url = new URL(cssLink);
        if (url.protocol !== "https:") return false;
        return url.pathname.toLowerCase().endsWith(".css");
    } catch {
        return false;
    }
}

/**
 * Inject the merchant's modal stylesheet, once validated. Replaces any
 * previously-injected modal CSS link so repeated `modal-css` messages don't
 * stack up `<link>` nodes in `<head>`.
 */
function applyModalCss(cssLink: unknown): void {
    if (!isSafeCssLink(cssLink)) {
        console.warn(
            "[Frak] Ignoring modal-css: cssLink is not a valid https .css URL"
        );
        return;
    }

    const existing = document.getElementById(MODAL_CSS_LINK_ID);
    if (existing) existing.remove();

    const style = document.createElement("link");
    style.id = MODAL_CSS_LINK_ID;
    style.rel = "stylesheet";
    style.href = cssLink;
    document.head.appendChild(style);
}

function isValidResolvedConfigPayload(data: unknown): data is {
    merchantId: string;
    domain: string;
    allowedDomains: string[];
    sourceUrl: string;
    pendingMergeToken?: string;
    sdkAnonymousId?: unknown;
    sdkSessionId?: string;
    sdkIdentity?: unknown;
    sdkConfig?: ResolvedSdkConfig;
} {
    if (!data || typeof data !== "object") return false;
    const d = data as Record<string, unknown>;
    return (
        typeof d.merchantId === "string" &&
        typeof d.domain === "string" &&
        Array.isArray(d.allowedDomains) &&
        d.allowedDomains.every((v: unknown) => typeof v === "string") &&
        typeof d.sourceUrl === "string"
    );
}

/**
 * Safely pull a named proof off the untrusted `sdkIdentity` payload.
 * `sdkIdentity` arrives as `unknown` on purpose — a malformed or partial
 * value must degrade to "no proof" rather than throw.
 */
function extractSdkProof(
    sdkIdentity: unknown,
    key: "merge" | "mergeSource" | "install"
): string | undefined {
    if (!sdkIdentity || typeof sdkIdentity !== "object") return undefined;
    const proofs = (sdkIdentity as Record<string, unknown>).proofs;
    if (!proofs || typeof proofs !== "object") return undefined;
    const proof = (proofs as Record<string, unknown>)[key];
    return typeof proof === "string" ? proof : undefined;
}

/**
 * The anonymous id `sdkIdentity`'s proofs are signed over. Read from
 * `sdkIdentity` itself, NOT from the sibling top-level `sdkAnonymousId`
 * field — they are separate keys on the same untrusted payload and a
 * tampered message can set them to different values.
 */
function extractSdkProvenId(sdkIdentity: unknown): string | undefined {
    if (!sdkIdentity || typeof sdkIdentity !== "object") return undefined;
    const id = (sdkIdentity as Record<string, unknown>).anonymousId;
    return typeof id === "string" ? id : undefined;
}

/**
 * Pick the merge target and the proof that covers it.
 *
 * A proof only verifies against the exact id it was signed over, so the
 * target must be that id, and anything else is refused. Each of the three
 * outcomes is still counted, so the refused population stays measurable.
 */
function resolveMergeTarget(sdkIdentity: unknown): {
    targetAnonymousId?: string;
    proof?: string;
} {
    const provenId = extractSdkProvenId(sdkIdentity);
    if (provenId) {
        const proof = extractSdkProof(sdkIdentity, "merge");
        trackEvent("merge_execute_target_source", {
            source: proof ? "proven" : "proven_unproven",
        });
        if (!proof) {
            return {};
        }
        return { targetAnonymousId: provenId, proof };
    }
    trackEvent("merge_execute_target_source", { source: "fallback" });
    return {};
}

/** Two retries, ~5s total: long enough for a blip, short enough to outlive. */
const MERGE_RETRY_DELAYS_MS = [1_000, 4_000];

type MergeBody = {
    mergeToken: string;
    targetAnonymousId: string;
    merchantId: string;
    proof?: string;
};

/**
 * One redemption attempt. A 4xx is the backend's decision and is reported as
 * final, so a new refusal code cannot become retryable by omission; only a
 * network failure or a 5xx is worth another try.
 */
async function attemptMerge(
    body: MergeBody
): Promise<{ retryable: boolean; errorType?: string }> {
    try {
        const { error } =
            await authenticatedBackendApi.user.identity.merge.execute.post(
                body
            );
        if (!error) return { retryable: false };

        const status = (error as { status?: number }).status;
        return {
            retryable: status === undefined || status >= 500,
            errorType:
                (error as { value?: { code?: string } })?.value?.code ??
                "unknown",
        };
    } catch (error) {
        return {
            retryable: true,
            errorType: error instanceof Error ? error.name : "unknown",
        };
    }
}

/** The token stays replayable for its TTL, which is what makes a repeat safe. */
async function postMergeWithRetry(
    body: MergeBody
): Promise<string | undefined> {
    for (let attempt = 0; ; attempt++) {
        const { retryable, errorType } = await attemptMerge(body);
        if (!errorType) return undefined;

        if (!retryable || attempt >= MERGE_RETRY_DELAYS_MS.length) {
            if (retryable) {
                console.warn("Unable to merge client identities", errorType);
            }
            return errorType;
        }
        await new Promise((resolve) =>
            setTimeout(resolve, MERGE_RETRY_DELAYS_MS[attempt])
        );
    }
}

/**
 * Redeem the `?fmt=` merge token the in-app-browser escape carried over.
 * Fire-and-forget: the escape already happened, so a failure costs the merge
 * hop and nothing the user can see — which is why it retries a blip first.
 */
function executeInAppRedirectMerge(
    pendingMergeToken: string,
    merchantId: string,
    sdkIdentity: unknown
): void {
    // Emitted before the target is resolved, so every `identity_ensure_failed`
    // below has a matching `executed` and the ratio cannot exceed 1.
    const startedAt = Date.now();
    trackEvent("identity_ensure_executed", { source: "inapp_redirect" });

    const { targetAnonymousId, proof } = resolveMergeTarget(sdkIdentity);
    if (!targetAnonymousId) {
        trackEvent("identity_ensure_failed", {
            source: "inapp_redirect",
            error_type: "no_merge_target",
        });
        return;
    }

    postMergeWithRetry({
        mergeToken: pendingMergeToken,
        targetAnonymousId,
        merchantId,
        proof,
    }).then((errorType) => {
        if (errorType) {
            trackEvent("identity_ensure_failed", {
                source: "inapp_redirect",
                error_type: errorType,
            });
            return;
        }
        trackEvent("identity_ensure_succeeded", {
            source: "inapp_redirect",
            duration_ms: Date.now() - startedAt,
        });
    });
}

function nonEmptyString(value: unknown): string | undefined {
    return typeof value === "string" && value ? value : undefined;
}

function resolveClientId(
    sdkIdentity: unknown,
    sdkAnonymousId: string | undefined
): string | undefined {
    // The proofs are signed over the proven id, so it outranks the top-level one.
    return iframeClientId || extractSdkProvenId(sdkIdentity) || sdkAnonymousId;
}

async function handleResolvedConfig(
    data: {
        merchantId: string;
        domain: string;
        allowedDomains: string[];
        sourceUrl: string;
        pendingMergeToken?: string;
        sdkAnonymousId?: unknown;
        sdkSessionId?: string;
        sdkIdentity?: unknown;
        sdkConfig?: ResolvedSdkConfig;
    },
    context: RpcRequestContext
): Promise<void> {
    if (!isValidResolvedConfigPayload(data)) {
        console.warn("[Frak] Invalid resolved-config payload, ignoring");
        return;
    }

    let parsedOrigin: string;
    try {
        parsedOrigin = new URL(data.sourceUrl).origin;
    } catch {
        console.warn("[Frak] Invalid sourceUrl in resolved-config, ignoring");
        return;
    }

    const originDomain = extractDomain(context.origin);
    // Only for operator-facing messages; never used for the allow-list check
    // below, which must compare against `null` and fail closed.
    const originLabel = originDomain ?? "<unparseable origin>";
    const store = resolvingContextStore.getState();

    const isOriginAllowed = data.allowedDomains
        .map((d) => d.replace(/^www\./, ""))
        .some((d) => d === originDomain);

    if (isOriginAllowed) {
        store.setTrustLevel("verified");
    } else if (data.merchantId) {
        store.setTrustLevel("dev-override");
        console.warn(
            `[Frak] Running on ${originLabel} with config for ${data.domain}. Register ${originLabel} in your dashboard for production use.`
        );
    } else {
        store.setTrustLevel("unverified");
        console.warn(
            `[Frak] Domain proof failed: origin ${originLabel} not in allowedDomains. Running in display-only mode (modals and wallet status will work, interactions are disabled).`,
            data.allowedDomains
        );
    }

    const installProof = extractSdkProof(data.sdkIdentity, "install");
    const mergeSourceProof = extractSdkProof(data.sdkIdentity, "mergeSource");
    const sdkAnonymousId = nonEmptyString(data.sdkAnonymousId);
    const clientId = resolveClientId(data.sdkIdentity, sdkAnonymousId);
    store.setContext({
        merchantId: data.merchantId,
        origin: parsedOrigin,
        sourceUrl: data.sourceUrl,
        ...(clientId && { clientId }),
        ...(installProof && { installProof }),
        ...(mergeSourceProof && { mergeSourceProof }),
    });
    if (clientId) clientIdStore.getState().setClientId(clientId);

    // Stitch SDK ↔ listener events: same anonymous id, same session. Normally
    // already set from the iframe's `clientId` / `sessionId` params; this
    // covers a launch that carried none.
    if (sdkAnonymousId) {
        updateGlobalProperties({ sdk_anonymous_id: sdkAnonymousId });
        setHostAnonymousId(sdkAnonymousId);
    }
    if (typeof data.sdkSessionId === "string") {
        setHostSessionId(data.sdkSessionId);
    }

    store.setBackendConfig(data.merchantId, data.sdkConfig);

    // Identity merge — only allowed for verified trust (origin in allowedDomains)
    const currentTrust = resolvingContextStore.getState().trustLevel;
    if (
        data.pendingMergeToken &&
        data.merchantId &&
        currentTrust === "verified"
    ) {
        executeInAppRedirectMerge(
            data.pendingMergeToken,
            data.merchantId,
            data.sdkIdentity
        );
    }

    if (!data.sdkConfig) return;

    applyBackendCss(data.sdkConfig);
    if (data.sdkConfig.lang) {
        // Queue — drained by Ring 1 once i18next is initialised.
        enqueueLanguageChange(data.sdkConfig.lang);
    }
}

function applyBackendCss(sdkConfig: ResolvedSdkConfig): void {
    if (!sdkConfig.css) return;

    const existing = document.getElementById(BACKEND_CSS_STYLE_ID);
    if (existing) existing.remove();

    const style = document.createElement("style");
    style.id = BACKEND_CSS_STYLE_ID;
    style.textContent = sdkConfig.css;
    document.head.appendChild(style);
}

/**
 * Seed the rewards query with what the page already fetched, so mounting the
 * sharing UI does not request them again. Never replaces newer data.
 */
async function seedEstimatedRewards(data: {
    merchantId: string;
    rewards: MerchantReward[];
    fetchedAt: number;
}): Promise<void> {
    if (
        !data ||
        typeof data.merchantId !== "string" ||
        !data.merchantId ||
        !Array.isArray(data.rewards) ||
        typeof data.fetchedAt !== "number"
    ) {
        console.warn("[Frak] Invalid merchant-rewards payload, ignoring");
        return;
    }

    await ensureHydrated();
    const { queryKey } = estimatedRewardsQueryOptions(data.merchantId);
    const current = queryClient.getQueryState(queryKey);
    // A future timestamp from the page would keep the seed fresh forever.
    const updatedAt = Math.min(data.fetchedAt, Date.now());
    if (current && current.dataUpdatedAt >= updatedAt) return;
    queryClient.setQueryData(queryKey, data.rewards, { updatedAt });
}

async function handleSsoRedirectComplete(data: {
    compressed: string;
}): Promise<void> {
    try {
        // Decompress the SSO data (SDK passed it through without decompression)
        const compressedParam = decompressJsonFromB64<[Session, SdkSession]>(
            data.compressed
        );

        if (!compressedParam) {
            console.error("[SSO Redirect] Failed to decompress SSO data");
            return;
        }

        const [session, sdkSession] = compressedParam;
        await processSsoCompletion(session, sdkSession);
    } catch (error) {
        console.error("[SSO Redirect] Error processing SSO redirect:", error);
    }
}
