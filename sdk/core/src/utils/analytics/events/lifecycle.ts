export type SdkHandshakeFailureReason = "timeout" | "asset_push" | "unknown";

/** Page and listener state when the handshake timed out. */
export type SdkHandshakeTimeoutContext = {
    visibility_state: DocumentVisibilityState;
    was_hidden: boolean;
    online: boolean;
    /** Absent when the caller built its own iframe. */
    listener_seen?: boolean;
    listener_error?: string;
    iframe_load_ms?: number;
};

/** The wallet iframe connected, but pushing one of the partner's assets to it failed. */
export type SdkAssetPushContext = {
    asset: "css" | "i18n" | "backup";
    error_name: string;
    error_message: string;
};

export type SdkLifecycleEventMap = {
    sdk_initialized: {
        sdk_version?: string;
    };
    sdk_iframe_connected: {
        handshake_duration_ms: number;
        after_timeout?: boolean;
    };
    sdk_iframe_handshake_failed:
        | ({ reason: "timeout" } & SdkHandshakeTimeoutContext)
        | ({ reason: "asset_push" } & SdkAssetPushContext)
        | { reason: "unknown" };
    /**
     * Emitted once per failed `initFrakSdk()` attempt in the CDN bootstrap,
     * through the page's SDK analytics client since no `FrakClient` exists yet.
     */
    sdk_init_failed: {
        reason: string;
        config_missing?: boolean;
        domain?: string;
    };
};
