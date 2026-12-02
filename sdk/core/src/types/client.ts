import type { SdkAnalytics } from "../utils/analytics/sdkAnalytics";
import type { FrakWalletSdkConfig } from "./config";
import type { IFrameTransport } from "./transport";

/**
 * Representing a Frak client, used to interact with the Frak Wallet
 */
export type FrakClient = {
    config: FrakWalletSdkConfig;
    /** Anonymous PostHog capture client of the page, absent when the build has no analytics. */
    analytics?: SdkAnalytics;
} & IFrameTransport;
