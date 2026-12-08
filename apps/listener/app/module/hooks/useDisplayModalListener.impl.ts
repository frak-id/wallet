import type {
    IFrameRpcSchema,
    ModalRpcStepsInput,
    ModalRpcStepsResultType,
    ModalStepTypes,
} from "@frak-labs/core-sdk";
import { parseRewardKind } from "@frak-labs/core-sdk/rewards";
import {
    Deferred,
    type ExtractReturnType,
    FrakRpcError,
    RpcErrorCodes,
    type RpcPromiseHandler,
    type RpcResponse,
} from "@frak-labs/frame-connector";
import { trackEvent } from "@frak-labs/wallet-shared/common/analytics";
import {
    ensureFreshSdkSession,
    type FreshSdkResult,
} from "@frak-labs/wallet-shared/common/auth/ensureFreshSdkSession";
import { sessionStore } from "@frak-labs/wallet-shared/stores/sessionStore";
import { modalStore, selectShouldFinish } from "@/module/stores/modalStore";
import { resolvingContextStore } from "@/module/stores/resolvingContextStore";
import type { DisplayedModalStep } from "@/module/stores/types";
import type { WalletRpcContext } from "@/module/types/context";
import { normalizeTargetInteraction } from "@/module/utils/normalizeTargetInteraction";
import { resolveBackendMetadata } from "@/module/utils/resolveBackendMetadata";
import type { UIRequest } from "@/ui/ListenerUiProvider";
import { supersededError } from "@/uiBus";

type OnDisplayModalRequest = RpcPromiseHandler<
    IFrameRpcSchema,
    "frak_displayModal",
    WalletRpcContext
>;

// The listener is mounted once for the iframe lifetime. The displayed modal
// stays live until a newer request of either type replaces it.
let settleDisplayed: (() => void) | null = null;

type DisplayModalDeps = {
    setRequest: (request: UIRequest) => void;
    isLatest: () => boolean;
};

/**
 * Heavy body for `frak_displayModal`. Loaded only when the partner site
 * actually triggers a modal — the eager listener entry keeps a thin shell
 * (`useDisplayModalListener.ts`) that lazy-imports this module on first call.
 */
export const handleDisplayModal = async (
    params: Parameters<OnDisplayModalRequest>[0],
    { setRequest, isLatest }: DisplayModalDeps
): Promise<ModalRpcStepsResultType> => {
    const backendConfig = resolvingContextStore.getState().backendSdkConfig;

    // If no modal to display, early exit
    const steps = coerceFinalActionToReward(params[0]);
    if (Object.keys(steps).length === 0) {
        settleDisplayed?.();
        settleDisplayed = null;
        modalStore.getState().clearModal();
        throw new FrakRpcError(
            RpcErrorCodes.invalidRequest,
            "No modals to display"
        );
    }

    // Format the steps for our step manager
    const stepsPrepared = prepareInputStepsArray(steps);

    // Build our initial result array
    const { currentResult, currentStep } = await filterStepsToDo({
        stepsPrepared,
    });

    // Nothing left to show: answer without superseding the modal on screen
    if (currentStep >= stepsPrepared.length) {
        return currentResult as ModalRpcStepsResultType;
    }

    // A newer request of either type arrived meanwhile and owns the UI
    if (!isLatest()) {
        throw supersededError();
    }
    settleDisplayed?.();

    const deferred = new Deferred<ModalRpcStepsResultType>();

    // Save the new modal
    modalStore.getState().setNewModal({
        // Current step + formatted steps
        currentStep,
        steps: stepsPrepared,
        // Initial result if any
        initialResult: currentResult as ModalRpcStepsResultType,
    });

    // Subscribe to modal state changes for THIS specific modal
    const unsubscribe = modalStore.subscribe((state) => {
        // If modal was cleared (no steps), ignore this state change
        if (!state.steps) return;

        // Check if modal is dismissed
        if (state.dismissed) {
            // User cancelled the modal
            deferred.reject(
                new FrakRpcError(
                    RpcErrorCodes.clientAborted,
                    "User dismissed the modal"
                )
            );
            unsubscribe();
            return;
        }

        // Check if modal is complete using the selector
        const finishResult = selectShouldFinish(state);
        if (finishResult) {
            // All steps completed successfully
            deferred.resolve(finishResult);
            unsubscribe();
        }
    });
    settleDisplayed = () => {
        unsubscribe();
        deferred.reject(supersededError());
    };

    const metadata = params[1] ?? {};
    const configMetadata = params[2] ?? {};
    const placementFromParams = params.at(3);
    const placementId =
        typeof placementFromParams === "string"
            ? placementFromParams
            : undefined;
    const placement = placementId
        ? backendConfig?.placements?.[placementId]
        : undefined;

    const emitter = async (
        response: RpcResponse<
            ExtractReturnType<IFrameRpcSchema, "frak_displayModal">
        >
    ) => {
        if (response.error) {
            deferred.reject(
                new FrakRpcError(
                    response.error.code,
                    response.error.message,
                    response.error.data
                )
            );
        } else if (response.result) {
            deferred.resolve(response.result);
        }
    };

    const resolved = resolveBackendMetadata(configMetadata, backendConfig);

    setRequest({
        type: "modal",
        metadata,
        steps,
        emitter,
        appName: resolved.appName,
        logoUrl: metadata?.header?.icon ?? resolved.logoUrl,
        homepageLink: resolved.homepageLink,
        targetInteraction: normalizeTargetInteraction(
            placement?.targetInteraction ?? params[1]?.targetInteraction
        ),
        rewardKind:
            parseRewardKind(placement?.rewardKind) ??
            parseRewardKind(metadata?.rewardKind),
        configMetadata,
        placement: placementId,
        i18n: {
            lang: configMetadata?.lang,
            context: steps?.final?.action?.key,
        },
    });

    trackModalDisplay(stepsPrepared, currentStep);

    // Wait for modal completion via deferred promise
    // This will either resolve when all steps complete or reject on dismissal
    return await deferred.promise;
};

/**
 * Track the display of the modal
 */
function trackModalDisplay(
    steps: ReturnType<typeof prepareInputStepsArray>,
    currentStep: number
) {
    const currentKey = steps[currentStep].key;
    let entryStep: string = currentKey;

    // In case of final step, track the underlying final-action key
    if (currentKey === "final") {
        const finalStepKey = steps[currentStep].params.action.key;
        if (finalStepKey) {
            entryStep = finalStepKey;
        }
    }

    trackEvent("modal_opened", {
        steps: steps.map((s) => s.key),
        entry_step: entryStep,
    });
}

/**
 * Prepare the input steps array
 */
function prepareInputStepsArray(steps: ModalRpcStepsInput) {
    // Build the initial array
    const inputSteps = Object.entries(steps).map(([key, params]) => ({
        key,
        params,
    })) as DisplayedModalStep<ModalStepTypes["key"]>[];

    // Sort the steps by importance
    inputSteps.sort(
        (a, b) => stepImportanceMap[a.key] - stepImportanceMap[b.key]
    );

    // Return the sorted array
    return inputSteps;
}

/**
 * Force a `final` step onto the reward screen.
 *
 * `action.key` arrives from the partner's SDK bundle, which a merchant CDN can
 * cache long after the `sharing` action was removed. Reward is the only action
 * left, so any other key — retired, absent, or malformed — resolves to it here,
 * before the steps reach the store, the i18n context and the analytics.
 */
export function coerceFinalActionToReward(
    steps: ModalRpcStepsInput
): ModalRpcStepsInput {
    const final = steps.final;
    if (!final || final.action?.key === "reward") {
        return steps;
    }
    return { ...steps, final: { ...final, action: { key: "reward" } } };
}

/**
 * Return the steps to do in the modal.
 *
 * The login step is auto-skipped only when the user has a LIVE session. A
 * `session` object can linger after the wallet token has died, so we confirm
 * with the server via `ensureFreshSdkSession` (never client-side `exp` — the
 * server is the sole authority) and, on a server-confirmed dead token, keep the
 * login step so the user re-authenticates in-iframe instead of proceeding with
 * a dead session. This is the listener's "soft re-login when something is
 * displayed" — it only runs while a modal is opening. As a bonus, a healthy
 * token is returned without a network call and a near-expiry one is reminted
 * here, so the modal proceeds with a fresh interaction token.
 */
export async function filterStepsToDo({
    stepsPrepared,
}: {
    stepsPrepared: Pick<ModalStepTypes, "key" | "params">[];
}) {
    const session = sessionStore.getState().session;

    // The current result (if already authenticated + session)
    let currentResult: ModalRpcStepsResultType<[]> = {};
    // Build our initial result array
    let currentStep = 0;

    // If the steps include login, auto-skip it only for a server-confirmed
    // live session. Transient failures ("stale") still skip — we never block
    // the user on a network blip; only a confirmed-dead token re-shows login.
    if (stepsPrepared.find((step) => step.key === "login") && session) {
        // Bound the renewal: an unresponsive /generate must not hang the modal
        // open indefinitely. On timeout we treat the session as "stale" (skip
        // login, proceed) — only a server-confirmed "dead" re-shows login.
        const timeout = new Promise<FreshSdkResult>((resolve) => {
            setTimeout(() => resolve({ status: "stale", sdk: null }), 5_000);
        });
        const sdk = await Promise.race([ensureFreshSdkSession(), timeout]);
        if (sdk.status !== "dead") {
            currentResult = {
                ...currentResult,
                login: { wallet: session.address },
            };
            currentStep++;
        }
    }

    return { currentStep, currentResult };
}

const stepImportanceMap: Record<ModalStepTypes["key"], number> = {
    // Jumpable steps
    login: -2,
    // Normal steps
    siweAuthenticate: 5,
    sendTransaction: 10,
    // Final step
    final: 100,
};
