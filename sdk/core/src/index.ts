// Clients

export { ssoPopupFeatures, ssoPopupName } from "./actions/openSso";
export { createIFrameFrakClient, setupClient } from "./clients";
// Config (reactive merchant config + identity)
export {
    getBackendUrl,
    getClientId,
    getClientIdAsync,
    getEnvironment,
    type ResolvedEnvironment,
    sdkConfigStore,
    setEnvironment,
    startEarlyRequests,
} from "./config";
// Constants
export { DEEP_LINK_SCHEME } from "./constants";
export type { InteractionTypeKey } from "./constants/interactionTypes";
// Context (FrakContext URL codec + attribution merge)
export {
    areAddressesEqual,
    FrakContextManager,
    type MergeAttributionInput,
    mergeAttribution,
} from "./context";
// Types
export type {
    AttributionDefaults,
    AttributionParams,
    ClientLifecycleEvent,
    CompressedData,
    ConditionGroup,
    ConditionOperator,
    Currency,
    DisplayModalParamsType,
    // RPC Sharing page
    DisplaySharingPageParamsType,
    DisplaySharingPageResultType,
    EstimatedReward,
    FiatAmounts,
    FinalActionType,
    FinalModalStepType,
    // Client
    FrakClient,
    // Utils
    FrakContext,
    FrakContextV1,
    FrakContextV2,
    FrakEnvironment,
    FrakLifecycleEvent,
    // Config
    FrakWalletSdkConfig,
    GetMerchantInformationReturnType,
    HashProtectedData,
    I18nConfig,
    IFrameLifecycleEvent,
    IFrameRpcSchema,
    // Transport
    IFrameTransport,
    // Compression
    KeyProvider,
    Language,
    ListenerPreloadOption,
    LocalizedI18nConfig,
    LoginModalStepType,
    MerchantConfigResponse,
    MerchantReward,
    ModalRpcMetadata,
    ModalRpcStepsInput,
    ModalRpcStepsResultType,
    // RPC Modal types
    ModalStepMetadata,
    // RPC Modal generics
    ModalStepTypes,
    OpenSsoArgsType,
    OpenSsoParamsType,
    OpenSsoReturnType,
    OpenSsoUrlParamsType,
    PendingRewardSummary,
    PrepareSsoParamsType,
    PrepareSsoReturnType,
    ProductDetails,
    ResolvedPlacement,
    ResolvedSdkConfig,
    RewardKind,
    RewardPromotion,
    RewardSummary,
    RewardTier,
    RuleCondition,
    RuleConditions,
    RuleField,
    SdkResolvedConfig,
    // RPC Interaction
    SendInteractionParamsType,
    SendTransactionModalStepType,
    SendTransactionReturnType,
    SendTransactionTxType,
    SharingPageEntryPoint,
    SharingPageProduct,
    SiweAuthenticateModalStepType,
    SiweAuthenticateReturnType,
    SiweAuthenticationParams,
    SsoMetadata,
    SubscriptionRewards,
    SubscriptionStepBy,
    SubscriptionStepRewards,
    TokenAmountType,
    // Tracking
    TrackArrivalParams,
    TrackArrivalResult,
    // Rpc
    UserReferralStatusType,
    UtmParams,
    WalletStatusReturnType,
} from "./types";

// Utils
export {
    type AppSpecificSsoMetadata,
    base64urlDecode,
    base64urlEncode,
    baseIframeProps,
    buildListenerUrl,
    type CompressedSsoData,
    clearAllCache,
    coerceProductCandidates,
    compressJsonToB64,
    createPostHogClient,
    type DeepLinkFallbackOptions,
    decodeProductsParam,
    decompressJsonFromB64,
    deleteQueryParamCaseInsensitive,
    detectPageLanguage,
    type FullSsoParams,
    findIframeInOpener,
    formatAmount,
    formatAmountParts,
    generateSsoUrl,
    getCurrencyAmountKey,
    getQueryParamCaseInsensitive,
    getSdkAnalytics,
    getStoredId,
    getSupportedCurrency,
    isInAppBrowser,
    isInstagramBrowser,
    isIOS,
    isMobile,
    normalizeProductDetails,
    normalizeSharingProduct,
    type PostHogClient,
    type PostHogClientOptions,
    type PostHogEvent,
    type PostHogProperties,
    redirectToExternalBrowser,
    type SdkAnalytics,
    sanitizeProductDetailsList,
    sanitizeSharingProducts,
    trackEvent,
    triggerDeepLinkWithFallback,
    withCache,
} from "./utils";
export type {
    SdkAssetPushContext,
    SdkEventMap,
    SdkHandshakeFailureReason,
} from "./utils/analytics";
