import { useCallback } from "react";

type DropZoneFiles = { files?: File[] };

/**
 * Ref callback for an `<s-drop-zone>` that calls `onFiles` once per selection.
 * Not `onChange`: Polaris's React shim adds its own native `change` listener
 * next to React 19's, so that handler runs twice for one chosen or dropped file.
 */
export function useDropZoneFiles(onFiles: (files: File[]) => void) {
    return useCallback(
        (zone: HTMLElement | null) => {
            if (!zone) return;
            // SAFETY: the tag's JSX types declare no `.files`, but the
            // runtime element is Polaris's DropZone, which has it.
            const onChange = () =>
                onFiles((zone as unknown as DropZoneFiles).files ?? []);
            zone.addEventListener("change", onChange);
            return () => zone.removeEventListener("change", onChange);
        },
        [onFiles]
    );
}
