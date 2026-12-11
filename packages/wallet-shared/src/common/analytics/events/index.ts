import type { AuthEventMap } from "./auth";
import type { DeepLinkEventMap } from "./deepLink";
import type { ExplorerEventMap } from "./explorer";
import type { FavoritesEventMap } from "./favorites";
import type { GameEventMap } from "./game";
import type { InstagramEventMap } from "./instagram";
import type { InstallEventMap } from "./install";
import type { ListenerMiscEventMap } from "./listener";
import type { ModalEventMap, WalletModalEventMap } from "./modal";
import type { MoneriumEventMap } from "./monerium";
import type { NotificationEventMap } from "./notification";
import type { OnboardingEventMap } from "./onboarding";
import type { PairingEventMap } from "./pairing";
import type { ReviewEventMap } from "./review";
import type { SharingEventMap } from "./sharing";
import type { TokensEventMap } from "./tokens";
import type { ListenerTxEventMap } from "./transaction";
import type { WalletMergeEventMap } from "./walletMerge";
import type { WalletUpgradeEventMap } from "./walletUpgrade";

export type { AuthEventMap } from "./auth";
export type { DeepLinkEventMap, DeepLinkSource } from "./deepLink";
export type { AppErrorSource } from "./diagnostics";
export type { ExplorerEventMap } from "./explorer";
export type { FavoritesEventMap } from "./favorites";
export type {
    FlowEndExtras,
    FlowEvents,
    FlowOutcome,
    FlowStartExtras,
} from "./flow";
export type { GameEventMap } from "./game";
export type { InstagramEventMap } from "./instagram";
export type {
    InstallCodeSurface,
    InstallEventMap,
    InstallPageView,
    InstallProbeSurface,
    InstallProbeUnavailableReason,
    InstallReferrerMissingReason,
    InstallSource,
    InstallStore,
} from "./install";
export type {
    InAppBrowserRedirectTarget,
    ListenerMiscEventMap,
    MergeExecuteTargetSource,
} from "./listener";
export type {
    ModalDismissSource,
    ModalEventMap,
    WalletModalEventMap,
} from "./modal";
export type {
    MoneriumCallbackOutcome,
    MoneriumEventMap,
    MoneriumOrderAmountBucket,
    MoneriumSiweFailure,
} from "./monerium";
export type {
    NotificationEventMap,
    NotificationOptInOutcome,
    NotificationTogglePhase,
} from "./notification";
export type {
    OnboardingAction,
    OnboardingEventMap,
    ReferralCodeKind,
    ReferralPrefillSource,
} from "./onboarding";
export type {
    PairingErrorState,
    PairingEventMap,
    PairingMode,
} from "./pairing";
export type { ReviewEventMap } from "./review";
export type { SharingEventMap, SharingSource } from "./sharing";
export type { TokensEventMap, TokensSendAmountBucket } from "./tokens";
export type { ListenerTxEventMap } from "./transaction";
export type {
    WalletMergeEventMap,
    WalletMergeMode,
    WalletMergeStep,
} from "./walletMerge";
export type { WalletUpgradeEventMap } from "./walletUpgrade";

export type EventMap = AuthEventMap &
    SharingEventMap &
    ModalEventMap &
    WalletModalEventMap &
    ListenerTxEventMap &
    ListenerMiscEventMap &
    OnboardingEventMap &
    NotificationEventMap &
    PairingEventMap &
    TokensEventMap &
    InstallEventMap &
    MoneriumEventMap &
    DeepLinkEventMap &
    WalletMergeEventMap &
    WalletUpgradeEventMap &
    ExplorerEventMap &
    FavoritesEventMap &
    GameEventMap &
    InstagramEventMap &
    ReviewEventMap;
