import {
    type DisplaySharingPageParamsType,
    type FrakWalletSdkConfig,
    formatAmount,
    type IFrameRpcSchema,
    type InteractionTypeKey,
    type Language,
    type ModalRpcMetadata,
    type ModalRpcStepsInput,
    type RewardKind,
} from "@frak-labs/core-sdk";
import { isPlanReward } from "@frak-labs/core-sdk/rewards";
import type {
    ExtractReturnType,
    RpcResponse,
} from "@frak-labs/frame-connector";
import { useFormattedEstimatedReward } from "@frak-labs/wallet-shared/common/hook/useFormattedEstimatedReward";
import { emitLifecycleEvent } from "@frak-labs/wallet-shared/common/utils/lifecycleEvents";
import {
    swapRewardPrefix,
    wordEstimatedReward,
} from "@frak-labs/wallet-shared/common/utils/rewardPhrase";
import type { TranslationKey } from "@frak-labs/wallet-shared/types";
import type { i18n, TOptions } from "i18next";
import {
    createContext,
    type PropsWithChildren,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import { resolvingContextStore } from "@/module/stores/resolvingContextStore";
import type { ResolvedSdkConfig } from "@/module/stores/types";
import { mapDeprecatedModalMetadata } from "@/module/utils/deprecatedModalMetadataMapper";
import {
    addCustomizedResources,
    mapI18nConfig,
} from "@/module/utils/i18nMapper";
import { rewardI18nContext } from "@/module/utils/rewardI18nContext";
import { uiBus } from "@/uiBus";

/**
 * TFunction overloads expect `Omit<TOptions, "context"> & { context?: string }` rather than raw
 * TOptions (whose $Dictionary intersection widens `context` to `any`). This alias bridges the gap.
 */
type TranslationOptions = Omit<TOptions, "context"> & { context?: string };

/** Keys resolvable in this app: it registers `customized` + `common` only. */
type ListenerKey = TranslationKey<"customized" | "common">;

export type GenericWalletUiType = {
    appName: string;
    logoUrl?: string;
    homepageLink?: string;
    placement?: string;
    targetInteraction?: InteractionTypeKey;
    rewardKind?: RewardKind;
    i18n?: {
        lang?: "en" | "fr";
        context?: string;
    };
    configMetadata: FrakWalletSdkConfig["metadata"];
};

/**
 * Type for the modal ui type
 */
export type ModalUiType = {
    type: "modal";
    metadata: ModalRpcMetadata;
    steps: ModalRpcStepsInput;
    emitter: (
        response: RpcResponse<
            ExtractReturnType<IFrameRpcSchema, "frak_displayModal">
        >
    ) => Promise<void>;
};

/**
 * Type for the sharing page ui type
 */
type SharingPageUiType = {
    type: "sharing";
    params: DisplaySharingPageParamsType;
    /** `params.metadata.entryPoint`, type-checked once by the RPC handler. */
    entryPoint?: string;
    emitter: (
        response: RpcResponse<
            ExtractReturnType<IFrameRpcSchema, "frak_displaySharingPage">
        >
    ) => Promise<void>;
};

export type UIRequest = (ModalUiType | SharingPageUiType) & GenericWalletUiType;

type UIContext = {
    currentRequest: UIRequest | undefined;
    setRequest: (request: UIRequest | undefined) => void;
    clearRequest: () => void;
    translation: {
        lang?: "en" | "fr";
        // Scoped to the namespaces this app registers below; `translation` is
        // deliberately absent from its bundle and would render as raw text.
        t: (key: ListenerKey, options?: TranslationOptions) => string;
        i18n: i18n;
        /** The request's i18n context, `rewardPlan` instead of `reward` when the reward is a subscription plan. */
        context: string | undefined;
    };
};

/**
 * Context for the different type of UI we can display
 */
const ListenerUiContext = createContext<UIContext | undefined>(undefined);

/**
 * Provider for the listener UI
 *  - Will directly display either the modal or the sharing page
 *  - Keep the state of either one in a shared context accessible with hooks
 */
export function ListenerUiProvider({ children }: PropsWithChildren) {
    // Initial translation context
    const { i18n: initialI18n } = useTranslation();
    // We are not using the safeResolvingContext here, since this component is init before the iframe is ready
    const resolvingContext = useStore(
        resolvingContextStore,
        (state) => state.context
    );
    const backendSdkConfig = useStore(
        resolvingContextStore,
        (state) => state.backendSdkConfig
    );
    // The current UI request
    const [currentRequest, setCurrentRequest] = useState<UIRequest | undefined>(
        undefined
    );

    const rewardCurrency =
        currentRequest?.configMetadata?.currency ?? backendSdkConfig?.currency;
    // The reward is fetched here only to feed the `{{ estimatedReward }}` i18n
    // interpolation variable. Surfaces that need the reward's shape (loading
    // state, payout type) fetch it themselves — react-query dedupes the call.
    const { data: reward } = useFormattedEstimatedReward({
        merchantId: resolvingContext?.merchantId,
        currency: rewardCurrency,
        targetInteraction: currentRequest?.targetInteraction,
        rewardKind: currentRequest?.rewardKind,
        context: currentRequest?.i18n?.context,
    });

    // Fallback when no campaign / reward is available: display a zero amount
    // formatted with the resolved currency (e.g. "0 €") so the raw
    // `{{ estimatedReward }}` template is never shown to end users.
    const estimatedRewardValue = useMemo(
        () => reward?.formatted ?? formatAmount(0, rewardCurrency),
        [reward?.formatted, rewardCurrency]
    );
    const isRewardCeiling = reward?.upTo === true;
    const isRewardFloor = reward?.from === true;
    const rewardParts = reward?.parts;
    const rewardContext = rewardI18nContext(
        currentRequest?.i18n?.context,
        isPlanReward(reward)
    );

    // Track pending clear timeout to prevent flashing on rapid close/open
    const clearTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // Save the current request + display the iframe
    const setRequest = useCallback((request: UIRequest | undefined) => {
        // Cancel any pending clear operation
        if (clearTimeoutRef.current) {
            clearTimeout(clearTimeoutRef.current);
            clearTimeoutRef.current = null;
        }
        setCurrentRequest(request);
        emitLifecycleEvent({ iframeLifecycle: "show" }, { targetOrigin: "*" });
    }, []);

    // Clear the current request + hide the iframe
    const clearRequest = useCallback(() => {
        // Cancel any existing clear timeout
        if (clearTimeoutRef.current) {
            clearTimeout(clearTimeoutRef.current);
        }

        emitLifecycleEvent({ iframeLifecycle: "hide" }, { targetOrigin: "*" });

        // Delay clearing to prevent flashing on rapid close/open
        clearTimeoutRef.current = setTimeout(() => {
            setCurrentRequest(undefined);
            clearTimeoutRef.current = null;
        }, 50); // 50ms delay allows new requests to cancel the clear
    }, []);

    const placementCss = useMemo(() => {
        const placementId = currentRequest?.placement;
        if (!placementId) return undefined;
        return backendSdkConfig?.placements?.[placementId]?.css;
    }, [backendSdkConfig?.placements, currentRequest?.placement]);

    useEffect(() => {
        const styleId = "frak-placement-css";
        document.getElementById(styleId)?.remove();

        if (!placementCss) {
            return;
        }

        const style = document.createElement("style");
        style.id = styleId;
        style.textContent = placementCss;
        document.head.appendChild(style);

        return () => {
            style.remove();
        };
    }, [placementCss]);

    // Subscribe to the UI bus so RPC handlers (Ring 0) can request UI
    // displays without holding a reference to React state.
    useEffect(() => uiBus.attach(setRequest), [setRequest]);

    const populateI18nResources = useCallback(
        (i18n: i18n, lang: Language, request?: UIRequest) => {
            if (!request) return;

            const deprecatedModalMetadata = mapDeprecatedModalMetadata(request);
            if (
                deprecatedModalMetadata &&
                Object.keys(deprecatedModalMetadata).length > 0
            ) {
                addCustomizedResources(i18n, lang, deprecatedModalMetadata);
            }

            const requestI18n =
                request.type === "sharing"
                    ? request.params.metadata?.i18n
                    : request.metadata.i18n;
            if (requestI18n) {
                mapI18nConfig(requestI18n, i18n);
            }

            const globalTranslations = backendSdkConfig?.translations;
            if (
                globalTranslations &&
                Object.keys(globalTranslations).length > 0
            ) {
                addCustomizedResources(i18n, lang, globalTranslations);
            }

            addPlacementTranslations({
                i18n,
                lang,
                placement: request.placement,
                placements: backendSdkConfig?.placements,
            });
        },
        [backendSdkConfig?.translations, backendSdkConfig?.placements]
    );

    /**
     * Build the new translation context for the listener UI
     *  - Set the language to the request language
     *  - Add some default variable (product name, product origin, context)
     */
    const translation = useMemo(() => {
        // Get the language from the request or the detected language from the i18n instance
        const lang =
            currentRequest?.i18n?.lang ??
            backendSdkConfig?.lang ??
            (initialI18n.language as Language);
        const context = {
            productName: currentRequest?.appName,
            productOrigin: resolvingContext?.origin,
            context: currentRequest?.i18n?.context,
        };
        // The figure worded as its plan wants it ("up to …", "from …"), bare for anything else.
        const customizedT = initialI18n.getFixedT(lang, "customized");
        const rewardWording = wordEstimatedReward(
            (key, options) => customizedT(key, options),
            { upTo: isRewardCeiling, from: isRewardFloor, parts: rewardParts },
            estimatedRewardValue
        );

        // Create the new i18n instance with the right context
        const i18n = initialI18n.cloneInstance({
            lng: lang,
            interpolation: {
                defaultVariables: {
                    ...context,
                    estimatedReward: estimatedRewardValue,
                    estimatedRewardPhrase: rewardWording.phrase,
                },
            },
            // Load both the default and the potentially customized i18n
            ns: ["customized", "common"],
            // Default ns is the user provided ns
            defaultNS: "customized",
            // Use the common (wallet-shared) fallback if not found in the custom ns
            fallbackNS: "common",
            // Force synchronous init so the clone is fully ready
            // (isInitialized=true, languages populated, namespaces marked
            // loaded) before this useMemo continues into populateI18nResources
            // / getFixedT. Otherwise i18next logs "i18next was not initialized"
            // and "namespace was not yet loaded" warnings on every modal open,
            // and consumers race the async init queued via setTimeout(load, 0).
            // Safe here: we have no backend plugin, so loadResources resolves
            // synchronously and the parent already shares the resourceStore.
            initAsync: false,
            // Skip the no-op `loadResources` call (we share the parent's
            // resourceStore — nothing to fetch). Setting `resources` to a
            // truthy value combined with `partialBundledLanguages: false`
            // makes i18next short-circuit `loadResources`, silencing the
            // "No backend was added via i18next.use" warning.
            partialBundledLanguages: false,
            resources: {},
        });

        // Populate the i18n resources
        populateI18nResources(i18n, lang, currentRequest);

        // Create the new t function with the right context
        // Note: context variables (productName, productOrigin, estimatedReward) are already
        // provided via defaultVariables in the cloneInstance call above
        const rawT = i18n.getFixedT(lang, null);
        const t = (key: ListenerKey, options?: TranslationOptions): string =>
            swapRewardPrefix(
                rawT(key, options),
                estimatedRewardValue,
                rewardWording.prefix
            );
        return { lang, i18n, t, context: rewardContext };
    }, [
        backendSdkConfig?.lang,
        currentRequest,
        resolvingContext?.origin,
        initialI18n,
        estimatedRewardValue,
        isRewardCeiling,
        isRewardFloor,
        rewardParts,
        rewardContext,
        populateI18nResources,
    ]);

    // Memoised so the context identity only changes when a member actually
    // changes: an inline literal here re-renders every consumer site on every
    // provider render.
    const contextValue = useMemo(
        () => ({
            currentRequest,
            setRequest,
            clearRequest,
            translation,
        }),
        [currentRequest, setRequest, clearRequest, translation]
    );

    return (
        <ListenerUiContext.Provider value={contextValue}>
            {children}
        </ListenerUiContext.Provider>
    );
}

/**
 * Access the top level listener UI context
 */
export function useListenerUI() {
    const context = useContext(ListenerUiContext);
    if (!context) {
        throw new Error(
            "useListenerUI must be used within a ListenerUiContext"
        );
    }
    return context;
}

/**
 * Custom hook to get the listener ui context when a request is present
 */
export function useListenerWithRequestUI() {
    const uiContext = useListenerUI();
    if (!uiContext.currentRequest) {
        throw new Error(
            "useListenerWithRequestUI must be used with a current request"
        );
    }
    return uiContext as Omit<UIContext, "currentRequest"> & {
        currentRequest: UIRequest;
    };
}

/**
 * Custom hook to get the listener ui context only when displaying a modal
 */
export function useModalListenerUI() {
    const uiContext = useListenerUI();
    if (uiContext.currentRequest?.type !== "modal") {
        throw new Error(
            "useModalListenerUI must be used within a modal displayed UI"
        );
    }
    return uiContext as Omit<UIContext, "currentRequest"> & {
        currentRequest: ModalUiType & GenericWalletUiType;
    };
}

/**
 * Custom hook to get the listener ui context only when displaying a sharing page
 */
export function useSharingListenerUI() {
    const uiContext = useListenerUI();
    if (uiContext.currentRequest?.type !== "sharing") {
        throw new Error(
            "useSharingListenerUI must be used within a sharing page displayed UI"
        );
    }
    return uiContext as Omit<UIContext, "currentRequest"> & {
        currentRequest: SharingPageUiType & GenericWalletUiType;
    };
}

function addPlacementTranslations({
    i18n,
    lang,
    placement,
    placements,
}: {
    i18n: i18n;
    lang: Language;
    placement: string | undefined;
    placements: ResolvedSdkConfig["placements"];
}): void {
    if (!placement) return;

    const placementTranslations = placements?.[placement]?.translations;
    if (!placementTranslations) return;
    if (Object.keys(placementTranslations).length === 0) return;

    addCustomizedResources(i18n, lang, placementTranslations);
}

/**
 * Custom hooks to get only the translation context
 */
export const useListenerTranslation = () => useListenerUI().translation;
