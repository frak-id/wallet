import { isRunningInProd } from "@frak-labs/app-essentials";
import { AffiliateContext } from "../domain/affiliate/context";
import { AttributionContext } from "../domain/attribution/context";
import { AuthContext } from "../domain/auth";
import { BillingContext } from "../domain/billing/context";
import { CampaignContext } from "../domain/campaign/context";
import { CampaignBankContext } from "../domain/campaign-bank/context";
import { GameContext } from "../domain/game/context";
import { IdentityContext } from "../domain/identity/context";
import { InstagramContext } from "../domain/instagram/context";
import { MerchantContext } from "../domain/merchant/context";
import { MoneriumContext } from "../domain/monerium/context";
import { NotificationContext } from "../domain/notifications/context";
import { PairingContext } from "../domain/pairing/context";
import { PromotionContext } from "../domain/promotion/context";
import { PurchasesContext } from "../domain/purchases/context";
import { ReferralCodeContext } from "../domain/referral-code/context";
import { RewardsContext } from "../domain/rewards/context";
import { WalletContext } from "../domain/wallet/context";
import { tokenMetadataRepository } from "../infrastructure/blockchain/TokenMetadataRepository";
import { webAuthNValidatorReader } from "../infrastructure/blockchain/WebAuthNValidatorReader";
import { DrandClient } from "../infrastructure/integrations/drand";
import { getPostHog } from "../infrastructure/integrations/posthog";
import { slackClient } from "../infrastructure/integrations/slack";
import { getTakeAdsClient } from "../infrastructure/integrations/takeads";
import { checkMerchantHomepage } from "../infrastructure/merchantSite";
import { pricingRepository } from "../infrastructure/pricing/PricingRepository";
import { AffiliateReportingOrchestrator } from "./AffiliateReportingOrchestrator";
import { BatchRewardOrchestrator } from "./BatchRewardOrchestrator";
import { BillingOrchestrator } from "./billing/BillingOrchestrator";
import { MonthlyBillOrchestrator } from "./billing/MonthlyBillOrchestrator";
import {
    CampaignOverviewOrchestrator,
    CampaignStatsOrchestrator,
} from "./campaigns";
import { ExplorerOrchestrator } from "./ExplorerOrchestrator";
import {
    FrakGameOrchestrator,
    GameDrawOrchestrator,
    GamePlayerOrchestrator,
    MissionUnlockOrchestrator,
} from "./game";
import {
    AnonymousMergeOrchestrator,
    AuthenticatorLookupOrchestrator,
    IdentityMergeService,
    IdentityOrchestrator,
    IdentityWeightService,
    InstallCredentialOrchestrator,
    PostHogPersonLinker,
    RecoveryClaimOrchestrator,
    WalletMergeOrchestrator,
    WalletSessionOrchestrator,
} from "./identity";
import { InteractionSubmissionOrchestrator } from "./interaction-submission";
import {
    CashbackRecapOrchestrator,
    FrakBankAdminOrchestrator,
    FrakGameAdminOrchestrator,
    IdentityLookupOrchestrator,
    PromotionAdminOrchestrator,
} from "./internal";
import { MemberQueryOrchestrator } from "./MemberQueryOrchestrator";
import { MoneriumSyncOrchestrator } from "./monerium";
import { NotificationOrchestrator } from "./NotificationOrchestrator";
import { PaymentNotificationOrchestrator } from "./PaymentNotificationOrchestrator";
import { PurchaseInteractionCreator } from "./PurchaseInteractionCreator";
import { PurchaseLinkingOrchestrator } from "./PurchaseLinkingOrchestrator";
import { PurchaseWebhookOrchestrator } from "./PurchaseWebhookOrchestrator";
import { PairingOrchestrator, PairingRouterOrchestrator } from "./pairing";
import { PromotionOrchestrator } from "./promotion";
import { RewardHistoryOrchestrator } from "./RewardHistoryOrchestrator";
import { RewardLifecycleOrchestrator } from "./RewardLifecycleOrchestrator";
import { ReferralCodeRedemptionOrchestrator } from "./referral-code";
import {
    InteractionContextBuilder,
    SubscriptionPlanOrchestrator,
} from "./reward";
import {
    MERCHANT_ALERTS_CHANNEL,
    SdkActivityOrchestrator,
} from "./SdkActivityOrchestrator";
import { SettlementOrchestrator } from "./SettlementOrchestrator";
import { SubscriptionResolutionOrchestrator } from "./SubscriptionResolutionOrchestrator";
import { TakeAdsIngestionOrchestrator } from "./TakeAdsIngestionOrchestrator";
import { WebhookResolverOrchestrator } from "./WebhookResolverOrchestrator";

const webhookResolverOrchestrator = new WebhookResolverOrchestrator(
    PurchasesContext.repositories.purchase,
    MerchantContext.repositories.merchant
);

const billingOrchestrator = new BillingOrchestrator(
    BillingContext.repositories.billingDocument,
    BillingContext.repositories.billingStorage,
    MerchantContext.repositories.merchant,
    RewardsContext.repositories.assetLog,
    BillingContext.services.computation,
    BillingContext.services.pdf,
    pricingRepository
);

const monthlyBillOrchestrator = new MonthlyBillOrchestrator(
    BillingContext.repositories.billingDocument,
    BillingContext.repositories.billingStorage,
    MerchantContext.repositories.merchant,
    RewardsContext.repositories.assetLog,
    BillingContext.services.computation,
    BillingContext.services.pdf,
    pricingRepository
);

const identityWeightService = new IdentityWeightService(
    IdentityContext.repositories.identity
);

const identityMergeService = new IdentityMergeService(
    AttributionContext.repositories.referralLink,
    IdentityContext.repositories.identity,
    MerchantContext.repositories.merchant,
    new PostHogPersonLinker(getPostHog()),
    RewardsContext.repositories.interactionLog
);

const identityOrchestrator = new IdentityOrchestrator(
    IdentityContext.repositories.identity,
    identityWeightService,
    identityMergeService,
    IdentityContext.services.identityProof
);

const interactionContextBuilder = new InteractionContextBuilder(
    AttributionContext.repositories.referralLink
);

const memberQueryOrchestrator = new MemberQueryOrchestrator(pricingRepository);

const notificationOrchestrator = new NotificationOrchestrator(
    NotificationContext.services.notifications,
    MerchantContext.repositories.merchant,
    NotificationContext.repositories.notificationBroadcast,
    memberQueryOrchestrator
);

const promotionOrchestrator = new PromotionOrchestrator(
    PromotionContext.repositories.promotion,
    MerchantContext.repositories.merchant,
    pricingRepository,
    CampaignContext.services.estimatedReward
);

const subscriptionPlanOrchestrator = new SubscriptionPlanOrchestrator(
    RewardsContext.repositories.assetLog,
    RewardsContext.repositories.interactionLog,
    CampaignContext.repositories.campaignRule,
    MerchantContext.repositories.merchant,
    CampaignContext.services.rewardCalculator,
    identityOrchestrator,
    pricingRepository
);

const batchRewardOrchestrator = new BatchRewardOrchestrator(
    RewardsContext.repositories.interactionLog,
    RewardsContext.repositories.assetLog,
    CampaignContext.services.ruleEngine,
    AttributionContext.services.referral,
    identityOrchestrator,
    interactionContextBuilder,
    MerchantContext.repositories.merchant,
    CampaignContext.repositories.campaignRule,
    promotionOrchestrator,
    subscriptionPlanOrchestrator,
    PurchasesContext.repositories.purchase
);

const purchaseInteractionCreator = new PurchaseInteractionCreator(
    RewardsContext.repositories.interactionLog,
    PurchasesContext.repositories.purchase
);

const purchaseLinkingOrchestrator = new PurchaseLinkingOrchestrator(
    PurchasesContext.repositories.purchase,
    PurchasesContext.repositories.purchaseClaim,
    identityOrchestrator,
    purchaseInteractionCreator
);

const rewardLifecycleOrchestrator = new RewardLifecycleOrchestrator(
    RewardsContext.repositories.assetLog,
    RewardsContext.repositories.interactionLog,
    CampaignContext.repositories.campaignRule,
    PromotionContext.repositories.promotion,
    subscriptionPlanOrchestrator
);

const purchaseWebhookOrchestrator = new PurchaseWebhookOrchestrator(
    PurchasesContext.repositories.purchase,
    PurchasesContext.repositories.purchaseClaim,
    purchaseInteractionCreator,
    identityOrchestrator,
    rewardLifecycleOrchestrator
);

const subscriptionResolutionOrchestrator =
    new SubscriptionResolutionOrchestrator(
        PurchasesContext.repositories.purchase,
        PurchasesContext.services.subscriptionConnection,
        RewardsContext.repositories.interactionLog,
        purchaseInteractionCreator,
        RewardsContext.repositories.assetLog
    );

const takeAdsIngestionOrchestrator = new TakeAdsIngestionOrchestrator(
    AffiliateContext.repositories.affiliateAttribution,
    AffiliateContext.repositories.affiliateSyncState,
    RewardsContext.repositories.interactionLog,
    purchaseInteractionCreator,
    rewardLifecycleOrchestrator,
    () => getTakeAdsClient()
);

const affiliateReportingOrchestrator = new AffiliateReportingOrchestrator(
    AffiliateContext.repositories.affiliateBrand,
    AffiliateContext.repositories.affiliateAttribution,
    () => getTakeAdsClient()
);

const settlementOrchestrator = new SettlementOrchestrator(
    RewardsContext.services.settlement,
    RewardsContext.repositories.assetLog,
    MerchantContext.repositories.merchant,
    IdentityContext.repositories.identity,
    RewardsContext.repositories.interactionLog,
    CampaignBankContext.repositories.campaignBank,
    tokenMetadataRepository
);
const rewardHistoryOrchestrator = new RewardHistoryOrchestrator(
    RewardsContext.repositories.assetLog,
    IdentityContext.repositories.identity,
    PurchasesContext.repositories.purchase,
    WalletContext.repositories.balances,
    pricingRepository,
    RewardsContext.services.rewardHistory,
    AttributionContext.repositories.referralLink,
    RewardsContext.repositories.interactionLog,
    CampaignContext.repositories.campaignRule
);

const campaignStatsOrchestrator = new CampaignStatsOrchestrator(
    pricingRepository
);

const campaignOverviewOrchestrator = new CampaignOverviewOrchestrator(
    pricingRepository
);

const explorerOrchestrator = new ExplorerOrchestrator(
    pricingRepository,
    promotionOrchestrator,
    MerchantContext.repositories.merchant,
    MerchantContext.services.resolve
);

const interactionSubmissionOrchestrator = new InteractionSubmissionOrchestrator(
    RewardsContext.repositories.interactionLog,
    AttributionContext.services.referral
);

const anonymousMergeOrchestrator = new AnonymousMergeOrchestrator(
    IdentityContext.services.anonymousMerge,
    IdentityContext.repositories.identity,
    identityOrchestrator,
    IdentityContext.services.identityProof
);

const missionUnlockOrchestrator = new MissionUnlockOrchestrator(
    RewardsContext.repositories.assetLog
);

const gamePlayerOrchestrator = new GamePlayerOrchestrator();

const frakGameOrchestrator = new FrakGameOrchestrator(
    GameContext.repositories.game,
    CampaignContext.repositories.campaignRule,
    MerchantContext.repositories.merchant,
    RewardsContext.repositories.interactionLog,
    gamePlayerOrchestrator,
    InstagramContext.repositories.instagramLink,
    InstagramContext.repositories.instagramPendingLink
);

const gameDrawOrchestrator = new GameDrawOrchestrator(
    GameContext.repositories.game,
    GameContext.repositories.gameDraw,
    gamePlayerOrchestrator,
    InstagramContext.repositories.instagramLink,
    InstagramContext.repositories.instagramPendingLink,
    InstagramContext.services.instagramVerification,
    IdentityContext.repositories.identity,
    MerchantContext.repositories.merchant,
    RewardsContext.repositories.assetLog,
    new DrandClient()
);

const frakGameAdminOrchestrator = new FrakGameAdminOrchestrator(
    GameContext.repositories.game,
    GameContext.repositories.gameDraw,
    ReferralCodeContext.repositories.referralCode,
    CampaignContext.repositories.campaignRule,
    CampaignContext.services.management,
    MerchantContext.repositories.merchant,
    MerchantContext.repositories.dnsCheck,
    gamePlayerOrchestrator,
    gameDrawOrchestrator,
    IdentityContext.repositories.identity,
    InstagramContext.repositories.instagramLink,
    InstagramContext.repositories.instagramPendingLink,
    RewardsContext.repositories.assetLog,
    notificationOrchestrator
);

const frakBankAdminOrchestrator = new FrakBankAdminOrchestrator(
    MerchantContext.repositories.merchant,
    CampaignBankContext.repositories.campaignBank,
    RewardsContext.repositories.assetLog,
    GameContext.repositories.game,
    GameContext.repositories.gameDraw,
    tokenMetadataRepository,
    settlementOrchestrator
);

const cashbackRecapOrchestrator = new CashbackRecapOrchestrator(
    pricingRepository
);

const promotionAdminOrchestrator = new PromotionAdminOrchestrator(
    PromotionContext.repositories.promotion,
    MerchantContext.repositories.merchant,
    RewardsContext.repositories.assetLog
);

const identityLookupOrchestrator = new IdentityLookupOrchestrator(
    IdentityContext.repositories.identity,
    InstagramContext.repositories.instagramLink,
    InstagramContext.repositories.instagramPendingLink
);

const referralCodeRedemptionOrchestrator =
    new ReferralCodeRedemptionOrchestrator(
        ReferralCodeContext.services.referralCode,
        AttributionContext.repositories.referralLink,
        IdentityContext.repositories.identity,
        RewardsContext.repositories.interactionLog,
        GameContext.repositories.game,
        frakGameOrchestrator
    );

const walletSessionOrchestrator = new WalletSessionOrchestrator(
    IdentityContext.repositories.walletBinding,
    AuthContext.repositories.authenticator,
    AuthContext.services.webAuthN,
    AuthContext.services.walletJwt,
    AuthContext.services.walletSdkSession,
    identityOrchestrator
);

const recoveryClaimOrchestrator = new RecoveryClaimOrchestrator(
    AuthContext.repositories.authenticator,
    IdentityContext.repositories.walletBinding,
    AuthContext.services.webAuthN,
    webAuthNValidatorReader,
    identityOrchestrator,
    walletSessionOrchestrator
);

const pairingRouterOrchestrator = new PairingRouterOrchestrator(
    PairingContext.repositories.pairing,
    PairingContext.repositories.pairingSignature,
    NotificationContext.services.notifications
);

const pairingOrchestrator = new PairingOrchestrator(
    PairingContext.repositories.pairing,
    PairingContext.repositories.pairingSignature,
    AuthContext.repositories.authenticator,
    IdentityContext.repositories.walletBinding,
    walletSessionOrchestrator
);

const walletMergeOrchestrator = new WalletMergeOrchestrator(
    AuthContext.repositories.authenticator,
    IdentityContext.repositories.walletBinding,
    IdentityContext.repositories.identity,
    identityWeightService,
    identityMergeService,
    webAuthNValidatorReader,
    AuthContext.services.webAuthN,
    walletSessionOrchestrator,
    pairingRouterOrchestrator
);

const authenticatorLookupOrchestrator = new AuthenticatorLookupOrchestrator(
    IdentityContext.repositories.walletBinding,
    IdentityContext.repositories.identity,
    AuthContext.repositories.authenticator
);

const installCredentialOrchestrator = new InstallCredentialOrchestrator(
    IdentityContext.repositories.identity,
    PurchasesContext.repositories.purchase,
    PurchasesContext.repositories.purchaseClaim
);

const moneriumSyncOrchestrator = new MoneriumSyncOrchestrator(
    MoneriumContext.repositories.connection,
    MoneriumContext.repositories.trackedOrder,
    MoneriumContext.services.status,
    MoneriumContext.services.orders,
    NotificationContext.services.notifications,
    MoneriumContext.rateLimitPause
);

const paymentNotificationOrchestrator = new PaymentNotificationOrchestrator(
    MerchantContext.repositories.merchant,
    MerchantContext.repositories.dnsCheck,
    slackClient
);

const sdkActivityOrchestrator = new SdkActivityOrchestrator(
    MerchantContext.repositories.sdkActivity,
    CampaignContext.repositories.campaignRule,
    checkMerchantHomepage,
    slackClient,
    isRunningInProd ? MERCHANT_ALERTS_CHANNEL : null
);

export namespace OrchestrationContext {
    export const orchestrators = {
        explorer: explorerOrchestrator,
        interactionSubmission: interactionSubmissionOrchestrator,
        memberQuery: memberQueryOrchestrator,
        campaignStats: campaignStatsOrchestrator,
        campaignOverview: campaignOverviewOrchestrator,
        anonymousMerge: anonymousMergeOrchestrator,
        batchReward: batchRewardOrchestrator,
        identity: identityOrchestrator,
        notification: notificationOrchestrator,
        purchaseLinking: purchaseLinkingOrchestrator,
        purchaseWebhook: purchaseWebhookOrchestrator,
        rewardLifecycle: rewardLifecycleOrchestrator,
        subscriptionPlan: subscriptionPlanOrchestrator,
        subscriptionResolution: subscriptionResolutionOrchestrator,
        rewardHistory: rewardHistoryOrchestrator,
        settlement: settlementOrchestrator,
        webhookResolver: webhookResolverOrchestrator,
        referralCodeRedemption: referralCodeRedemptionOrchestrator,
        frakGame: frakGameOrchestrator,
        gameDraw: gameDrawOrchestrator,
        frakGameAdmin: frakGameAdminOrchestrator,
        frakBankAdmin: frakBankAdminOrchestrator,
        cashbackRecap: cashbackRecapOrchestrator,
        promotionAdmin: promotionAdminOrchestrator,
        promotion: promotionOrchestrator,
        identityLookup: identityLookupOrchestrator,
        missionUnlock: missionUnlockOrchestrator,
        walletMerge: walletMergeOrchestrator,
        walletSession: walletSessionOrchestrator,
        recoveryClaim: recoveryClaimOrchestrator,
        authenticatorLookup: authenticatorLookupOrchestrator,
        installCredential: installCredentialOrchestrator,
        pairing: pairingOrchestrator,
        pairingRouter: pairingRouterOrchestrator,
        takeAdsIngestion: takeAdsIngestionOrchestrator,
        affiliateReporting: affiliateReportingOrchestrator,
        billing: billingOrchestrator,
        monthlyBill: monthlyBillOrchestrator,
        moneriumSync: moneriumSyncOrchestrator,
        paymentNotification: paymentNotificationOrchestrator,
        sdkActivity: sdkActivityOrchestrator,
    };
}
