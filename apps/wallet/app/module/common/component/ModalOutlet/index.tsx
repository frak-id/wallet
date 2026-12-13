import { recordError } from "@frak-labs/wallet-shared";
import { CatchBoundary } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { DetailOverlay } from "@/module/common/component/DetailOverlay";
import { useNativeSwipeBackGate } from "@/module/common/hook/useNativeSwipeBackGate";
import { isSwipeToCloseModal } from "@/module/common/utils/swipeToCloseModal";
import { RewardCodeSuccessModal } from "@/module/reward-code/component/RewardCodeSuccessModal";
import { modalErrorStore } from "@/module/stores/modalErrorStore";
import { modalStore, selectModal } from "@/module/stores/modalStore";
import { EmptyPendingGainsModal } from "@/module/tokens/component/EmptyPendingGainsModal";
import { EmptyTransferModal } from "@/module/tokens/component/EmptyTransferModal";
import { EmptyTransferredGainsModal } from "@/module/tokens/component/EmptyTransferredGainsModal";
import { TransferModal } from "@/module/tokens/component/TransferModal";

// Lazy-loaded: each modal is reached only via explicit user action and pulls a
// non-trivial subtree (e.g. MoneriumBankFlow ~70KB across 12 files; Keypass pulls
// AuthenticateWithPhone → LaunchPairing → qr + react-hook-form). Keeping them
// out of the entry chunk shrinks first paint by ~150KB. Modal animations mask
// the ~50ms chunk fetch so `fallback={null}` is fine.
const ExplorerDetail = lazy(() =>
    import("@/module/explorer/component/ExplorerDetail").then((m) => ({
        default: m.ExplorerDetail,
    }))
);
const MoneriumBankFlow = lazy(() =>
    import("@/module/monerium/component/MoneriumBankFlow").then((m) => ({
        default: m.MoneriumBankFlow,
    }))
);
const Keypass = lazy(() =>
    import("@/module/onboarding/component/Keypass").then((m) => ({
        default: m.Keypass,
    }))
);
const RewardDetailModal = lazy(() =>
    import("@/module/history/component/RewardDetailModal").then((m) => ({
        default: m.RewardDetailModal,
    }))
);
const MoneriumOrderDetailModal = lazy(() =>
    import("@/module/history/component/MoneriumOrderDetailModal").then((m) => ({
        default: m.MoneriumOrderDetailModal,
    }))
);
const GameResultSheet = lazy(() =>
    import("@/module/game/component/GameResultSheet").then((m) => ({
        default: m.GameResultSheet,
    }))
);
const GameWinModal = lazy(() =>
    import("@/module/game/component/GameWinModal").then((m) => ({
        default: m.GameWinModal,
    }))
);
const PromotionLaunchModal = lazy(() =>
    import("@/module/promotion/component/PromotionLaunchModal").then((m) => ({
        default: m.PromotionLaunchModal,
    }))
);
const EditReferralCodeSheet = lazy(() =>
    import("@/module/referral/component/EditReferralCodeSheet").then((m) => ({
        default: m.EditReferralCodeSheet,
    }))
);
const EmailNotFoundModal = lazy(() =>
    import("@/module/authentication/component/EmailNotFoundModal").then(
        (m) => ({
            default: m.EmailNotFoundModal,
        })
    )
);
const ReauthModal = lazy(() =>
    import("@/module/authentication/component/ReauthModal").then((m) => ({
        default: m.ReauthModal,
    }))
);
const DistantReauthModal = lazy(() =>
    import("@/module/authentication/component/DistantReauthModal").then(
        (m) => ({
            default: m.DistantReauthModal,
        })
    )
);
const WalletUpgradeModal = lazy(() =>
    import("@/module/wallet-upgrade/component/WalletUpgradeModal").then(
        (m) => ({
            default: m.WalletUpgradeModal,
        })
    )
);
const WelcomeDetail = lazy(() =>
    import("@/module/wallet/component/WelcomeCard/WelcomeDetail").then((m) => ({
        default: m.WelcomeDetail,
    }))
);
const PendingGainsModal = lazy(() =>
    import("@/module/tokens/component/PendingGainsModal").then((m) => ({
        default: m.PendingGainsModal,
    }))
);

/** The modal is closed on catch, so the boundary has nothing left to render. */
const renderNothing = () => null;

/** Global modal outlet — mounted once at the app root. */
export function ModalOutlet() {
    const modal = modalStore(selectModal);
    const closeModal = modalStore((s) => s.closeModal);
    useNativeSwipeBackGate();

    if (!modal) return null;

    return (
        <CatchBoundary
            getResetKey={() => modal.id}
            onCatch={(error) => {
                recordError(error, {
                    source: "error_boundary",
                    context: { stage: "modal_load", modal_id: modal.id },
                });
                // Close rather than render a fallback in the modal slot: a
                // broken modal left on screen has no exit. The toast is what
                // tells the user why it vanished.
                closeModal();
                modalErrorStore.getState().raise();
            }}
            errorComponent={renderNothing}
        >
            {/* Seven modals share `DetailOverlay` at this position; without a
                key, closing one over another reuses the instance and its
                already-closing state, so the survivor cannot close. */}
            <Suspense fallback={null} key={modal.id}>
                {renderModal(modal, closeModal)}
            </Suspense>
        </CatchBoundary>
    );
}

function renderModal(
    modal: NonNullable<ReturnType<typeof selectModal>>,
    closeModal: () => void
) {
    const swipeToClose = isSwipeToCloseModal(modal.id);
    switch (modal.id) {
        case "emptyTransfer":
            return <EmptyTransferModal onClose={closeModal} />;
        case "emptyPendingGains":
            return <EmptyPendingGainsModal onClose={closeModal} />;
        case "pendingGains":
            return <PendingGainsModal onClose={closeModal} />;
        case "emptyTransferredGains":
            return <EmptyTransferredGainsModal onClose={closeModal} />;
        case "transfer":
            return <TransferModal onClose={closeModal} />;
        case "keypass":
            return (
                <Keypass
                    onClose={closeModal}
                    onAuthSuccess={modal.onAuthSuccess}
                    email={modal.email}
                />
            );
        case "rewardCodeSuccess":
            return (
                <RewardCodeSuccessModal
                    onClose={closeModal}
                    merchant={modal.merchant}
                    actionLabel={modal.actionLabel}
                />
            );
        case "explorerDetail":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    swipeToClose={swipeToClose}
                    labelKey="wallet.modal.explorerDetail.ariaLabel"
                >
                    {({ handleClose }) => (
                        <ExplorerDetail
                            merchant={modal.merchant}
                            onClose={handleClose}
                        />
                    )}
                </DetailOverlay>
            );
        case "welcomeDetail":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    swipeToClose={swipeToClose}
                    labelKey="wallet.modal.welcomeDetail.ariaLabel"
                >
                    {({ handleClose }) => (
                        <WelcomeDetail onClose={handleClose} />
                    )}
                </DetailOverlay>
            );
        case "moneriumBankFlow":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    swipeToClose={swipeToClose}
                    labelKey="wallet.modal.moneriumBankFlow.ariaLabel"
                >
                    {({ handleClose }) => (
                        <MoneriumBankFlow onClose={handleClose} />
                    )}
                </DetailOverlay>
            );
        case "rewardDetail":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    swipeToClose={swipeToClose}
                    labelKey="wallet.modal.rewardDetail.ariaLabel"
                >
                    {({ handleClose }) => (
                        <RewardDetailModal
                            item={modal.item}
                            onClose={handleClose}
                        />
                    )}
                </DetailOverlay>
            );
        case "moneriumOrderDetail":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    swipeToClose={swipeToClose}
                    labelKey="wallet.modal.moneriumOrderDetail.ariaLabel"
                >
                    {({ handleClose }) => (
                        <MoneriumOrderDetailModal
                            order={modal.order}
                            onClose={handleClose}
                        />
                    )}
                </DetailOverlay>
            );
        case "gameResult":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    swipeToClose={swipeToClose}
                    variant="bottomSheet"
                    labelKey="wallet.modal.gameResult.ariaLabel"
                >
                    {({ handleClose }) => (
                        <GameResultSheet
                            result={modal.result}
                            onClose={handleClose}
                        />
                    )}
                </DetailOverlay>
            );
        case "gameWin":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    labelKey="wallet.modal.gameWin.ariaLabel"
                >
                    {({ handleClose }) => (
                        <GameWinModal
                            result={modal.result}
                            onClose={handleClose}
                        />
                    )}
                </DetailOverlay>
            );
        case "promotionLaunch":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    labelKey="wallet.modal.promotionLaunch.ariaLabel"
                >
                    {({ handleClose }) => (
                        <PromotionLaunchModal
                            promotion={modal.promotion}
                            onClose={handleClose}
                        />
                    )}
                </DetailOverlay>
            );
        case "editReferralCode":
            return (
                <DetailOverlay
                    onClose={closeModal}
                    swipeToClose={swipeToClose}
                    variant="bottomSheet"
                    labelKey="wallet.modal.editReferralCode.ariaLabel"
                >
                    {({ handleClose }) => (
                        <EditReferralCodeSheet
                            onClose={handleClose}
                            onSaved={modal.onSaved}
                        />
                    )}
                </DetailOverlay>
            );
        case "emailNotFound":
            return (
                <EmailNotFoundModal onClose={closeModal} email={modal.email} />
            );
        case "reauth":
            return (
                <ReauthModal
                    reason={modal.reason}
                    onAuthSuccess={modal.onAuthSuccess}
                    onClose={closeModal}
                />
            );
        case "walletUpgrade":
            return <WalletUpgradeModal onClose={closeModal} />;
        case "distant-reauth":
            return (
                <DistantReauthModal
                    authenticatorHints={modal.authenticatorHints}
                    onClose={closeModal}
                />
            );
    }
}
