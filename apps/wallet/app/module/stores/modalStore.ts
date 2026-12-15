/**
 * Modals are stacked: opening a new one pushes the previous onto the stack,
 * and closing pops it.
 *
 * TODO: Replace with route-based modals once TanStack Router parallel
 * routing lands: https://github.com/TanStack/router/pull/6302
 */

import type { MoneriumOrderDto } from "@backend-domain/monerium/schemas";
import type { GameResult } from "@frak-labs/backend-elysia/domain/game/schemas";
import type { ExplorerMerchantItem } from "@frak-labs/backend-elysia/orchestration/schemas";
import {
    type RewardHistoryItem,
    recordError,
    trackEvent,
} from "@frak-labs/wallet-shared";
import { create } from "zustand";

/**
 * Discriminated union of every modal in the wallet app.
 * Extend with new variants (and optional per-variant props) as needed.
 */
type ModalState =
    | { id: "emptyTransfer" }
    | { id: "emptyPendingGains" }
    | { id: "pendingGains" }
    | { id: "emptyTransferredGains" }
    | { id: "transfer" }
    | { id: "explorerDetail"; merchant: ExplorerMerchantItem }
    | { id: "welcomeDetail" }
    | { id: "keypass"; onAuthSuccess: () => void; email?: string }
    | {
          id: "rewardCodeSuccess";
          merchant?: { name: string; domain?: string };
          /** Runs on dismissal, however it arrives — see `closeModal`. Only
           * for an opener that owes a transition: `/reward-code` continues
           * to `/register`, the install handoff exits to `/wallet`. An opener
           * whose own page is already the destination MUST omit it — a
           * self-navigation there re-runs `beforeLoad`, which can bounce the
           * user off the page they just dismissed the modal on. */
          onExit?: () => void;
          /** Label for an explicit dismiss button, where nothing else on the
           * page offers a way out. */
          actionLabel?: string;
      }
    | { id: "moneriumBankFlow" }
    | { id: "moneriumOrderDetail"; order: MoneriumOrderDto }
    | { id: "rewardDetail"; item: RewardHistoryItem }
    | { id: "gameResult"; result: GameResult }
    | { id: "gameWin"; result: GameResult }
    | {
          id: "promotionLaunch";
          promotion: NonNullable<ExplorerMerchantItem["promotion"]>;
      }
    | { id: "editReferralCode"; onSaved: () => void }
    | { id: "emailNotFound"; email: string }
    | { id: "walletUpgrade" }
    | {
          /**
           * Biometric re-auth prompt.
           * - `reason: "grace"` → the wallet token still works server-side but
           *   is nearing expiry (proactive nudge). Dismissing just closes; the
           *   session keeps working.
           * - `reason: "dead"` → the wallet token is confirmed unusable: either
           *   its client `exp` has passed OR the server returned a 401 (incl.
           *   key rotation / revocation, where `exp` is still in the future).
           *   Re-auth is the primary action and dismissing logs out — unless a
           *   fresh session was minted meanwhile (e.g. re-auth in another tab).
           */
          id: "reauth";
          reason: "grace" | "dead";
          onAuthSuccess?: () => void;
      }
    | {
          /**
           * Re-pair prompt for a dead PAIRED (distant-webauthn) session. Seeded
           * with the dead session's authenticatorId so the backend-enforced
           * allow-list restricts re-pairing to the same wallet. Dismissal logs
           * out (token is server-confirmed dead with no local recovery path).
           */
          id: "distant-reauth";
          authenticatorHints: string[];
      };

const maxStackDepth = 5;

type ModalStore = {
    stack: ModalState[];
    modal: ModalState | null;
    openModal: (modal: ModalState) => void;
    closeModal: () => void;
    /**
     * Clears every modal without running any opener's exit. For a navigation
     * that is already going where the caller wants: an exit here would fire a
     * second, competing one. Dismissal is `closeModal`.
     */
    dismissAll: () => void;
};

/**
 * A variant whose opener owns the exit must have it run exactly once,
 * whatever removed it — its own button, a pop, a same-id replacement, or
 * eviction from a full stack. Collected during the update and fired after
 * it commits: running one inside the updater lets whatever it triggers be
 * clobbered by the very `set` that is still returning.
 */
function exitOf(modal: ModalState | null | undefined): (() => void) | null {
    return (modal?.id === "rewardCodeSuccess" ? modal.onExit : null) ?? null;
}

/** Fires after the update commits, never inside the updater. */
function settleExits(modals: (ModalState | null | undefined)[]) {
    for (const modal of modals) {
        const exit = exitOf(modal);
        if (!exit) continue;
        queueMicrotask(() => {
            try {
                exit();
            } catch (error) {
                // A throwing exit would otherwise surface as a context-free
                // uncaught error one turn removed from its opener.
                recordError(error, { context: { modal_exit: modal?.id } });
            }
        });
    }
}

/**
 * The stack the given modal leaves behind, plus every entry that fell out
 * of it — a same-id duplicate, or the oldest once the depth cap is hit.
 */
function restack(
    state: { modal: ModalState | null; stack: ModalState[] },
    next: ModalState
) {
    const duplicates = state.stack.filter((m) => m.id === next.id);
    const kept = state.stack.filter((m) => m.id !== next.id);
    const pushed = state.modal ? [...kept, state.modal] : kept;
    return {
        stack: pushed.slice(-maxStackDepth),
        dropped: [...duplicates, ...pushed.slice(0, -maxStackDepth)],
    };
}

export const modalStore = create<ModalStore>()((set) => ({
    stack: [],
    modal: null,
    openModal: (modal) =>
        set((state) => {
            // Reopening the same modal refreshes its data; the outgoing
            // state is gone either way, so its exit is owed.
            if (state.modal?.id === modal.id) {
                settleExits([state.modal]);
                return { modal };
            }

            const { stack, dropped } = restack(state, modal);
            settleExits(dropped);
            return { modal, stack };
        }),
    closeModal: () =>
        set((state) => {
            settleExits([state.modal]);

            if (state.stack.length === 0) {
                return { modal: null, stack: [] };
            }
            const newStack = [...state.stack];
            const previous = newStack.pop() ?? null;
            return { modal: previous, stack: newStack };
        }),
    dismissAll: () => set({ modal: null, stack: [] }),
}));

/**
 * Selector: the current modal state (or null).
 */
export const selectModal = (state: ModalStore) => state.modal;

/**
 * Auto-tracking subscription — mirrors the route `$pageview` auto-tracking
 * philosophy. Every modal transition through `ModalOutlet` produces a
 * `wallet_modal_opened` + `wallet_modal_closed` pair without requiring
 * any per-modal instrumentation.
 *
 * `from_stack = true` means the modal re-appeared because the user closed
 * a modal stacked on top of it (e.g. close `keypass` to reveal `transfer`
 * again). Lets dashboards exclude those transitions if they want clean
 * "new intent" counts.
 */
let currentOpenedAt: number | null = null;
modalStore.subscribe((state, prev) => {
    const current = state.modal?.id;
    const previous = prev.modal?.id;
    if (current === previous) return;

    if (previous && currentOpenedAt !== null) {
        trackEvent("wallet_modal_closed", {
            modal: previous,
            duration_ms: Date.now() - currentOpenedAt,
        });
    }

    if (current) {
        currentOpenedAt = Date.now();
        // If the new current modal was already in the previous stack,
        // the user popped back to it rather than opening a fresh one.
        const fromStack = prev.stack.some((m) => m.id === current);
        trackEvent("wallet_modal_opened", {
            modal: current,
            from_stack: fromStack,
            merchant_id: getModalMerchantId(state.modal),
        });
    } else {
        currentOpenedAt = null;
    }
});

function getModalMerchantId(modal: ModalState | null): string | undefined {
    if (!modal) return undefined;
    switch (modal.id) {
        case "explorerDetail":
            return modal.merchant.id;
        case "rewardDetail":
            return modal.item.merchant.id;
        default:
            return undefined;
    }
}
