import { getStoredId } from "@frak-labs/core-sdk";
import { clientIdStore } from "../../stores/clientIdStore";

const INSTALL_ID_STORAGE_KEY = "frak_analytics_install_id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let hostAnonymousId: string | undefined;
let hostSessionId: string | undefined;

/** Per-install anonymous id of the wallet. */
export function getInstallId(): string {
    return getStoredId(INSTALL_ID_STORAGE_KEY);
}

/** Id handed over by the host that opened this surface (URL param, RPC). */
export function rememberHostAnonymousId(id?: string | null) {
    if (id) hostAnonymousId = id;
}

/**
 * Session handed over by the SDK, so its events and the listener's share one.
 * The embedding page controls it and it ends up in a request header: UUIDs only.
 */
export function rememberHostSessionId(id?: string | null) {
    if (id && UUID.test(id)) hostSessionId = id;
}

export function getHostSessionId(): string | undefined {
    return hostSessionId;
}

/** Host id, then the SDK-seeded `clientIdStore` id, then the install id. */
export function resolveAnonymousId(): string {
    return (
        hostAnonymousId || clientIdStore.getState().clientId || getInstallId()
    );
}
