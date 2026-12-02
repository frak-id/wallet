import type { Address } from "viem";
import { sessionStore } from "../../stores/sessionStore";
import type { Session } from "../../types/Session";
import { decodeTokenPayload } from "../utils/tokenExpiry";
import { rememberHostAnonymousId } from "./anonymousId";
import {
    getAnalyticsClient,
    getPlatformInfo,
    withAnalyticsClient,
} from "./client";
import { crashlytics } from "./crashlytics";

type IdentitySession = Pick<Session, "address" | "type">;

let currentWallet: Address | undefined;
let identifiedGroupId: string | undefined;
let started = false;

/** The SDK JWT's `identityGroupId` for `wallet`; tokens minted before the claim carry none. */
function identityGroupIdFor(wallet: Address): string | undefined {
    const token = sessionStore.getState().sdkSession?.token;
    const payload = token ? decodeTokenPayload(token) : null;
    if (
        typeof payload?.identityGroupId !== "string" ||
        typeof payload.address !== "string" ||
        payload.address.toLowerCase() !== wallet.toLowerCase()
    ) {
        return undefined;
    }
    return payload.identityGroupId || undefined;
}

function forgetIdentity() {
    withAnalyticsClient((client) => {
        client.reset();
        client.register({ wallet: undefined });
    });
    void crashlytics?.setUserId("");
}

/**
 * Mirror the session onto analytics: the PostHog person is the identity group
 * carried by the SDK JWT, and the wallet stays anonymous until a token has it.
 */
export function syncWallet(session: IdentitySession | null | undefined) {
    const wallet = session?.address;
    const groupId = wallet ? identityGroupIdFor(wallet) : undefined;
    const walletChanged = wallet !== currentWallet;
    if (!walletChanged && (!groupId || groupId === identifiedGroupId)) return;

    const hadWallet = currentWallet !== undefined;
    currentWallet = wallet;
    if (!session || !wallet) {
        identifiedGroupId = undefined;
        if (hadWallet) forgetIdentity();
        return;
    }
    const sessionType = session.type ?? "webauthn";
    if (walletChanged) {
        void crashlytics?.setUserId(wallet);
        void crashlytics?.setKey("session_type", sessionType);
    }
    identifiedGroupId = groupId;
    withAnalyticsClient((client) => {
        // `identify` resets first on another person; with no group yet, the previous one must not carry on.
        if (groupId) {
            client.identify(groupId, {
                wallet,
                session_type: sessionType,
                ...getPlatformInfo(),
            });
        } else if (client.isIdentified) {
            client.reset();
        }
        client.register({ wallet });
    });
}

/** Follow the session store (wallet and SDK JWT); a persisted identity without a session is dropped. */
export function startIdentity() {
    if (!started) {
        started = true;
        sessionStore.subscribe((state) => syncWallet(state.session));
    }
    const session = sessionStore.getState().session;
    if (!session && getAnalyticsClient()?.isIdentified) forgetIdentity();
    syncWallet(session);
}

/** Adopt the id of the host that opened this surface; read on the next event. */
export function setHostAnonymousId(id?: string | null) {
    rememberHostAnonymousId(id);
}
