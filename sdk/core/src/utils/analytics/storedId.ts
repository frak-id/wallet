import { uuidv7 } from "./postHogClient";

const memoryIds = new Map<string, string>();

/**
 * Per-browser id persisted under `storageKey` in `localStorage`, or an
 * in-memory id for the page lifetime when storage is blocked or throws.
 * @ignore
 */
export function getStoredId(storageKey: string): string {
    try {
        const stored = window.localStorage.getItem(storageKey);
        if (stored) return stored;
        const minted = uuidv7();
        window.localStorage.setItem(storageKey, minted);
        return minted;
    } catch {
        let id = memoryIds.get(storageKey);
        if (!id) {
            id = uuidv7();
            memoryIds.set(storageKey, id);
        }
        return id;
    }
}
