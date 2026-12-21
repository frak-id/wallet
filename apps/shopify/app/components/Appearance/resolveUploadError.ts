const UPLOAD_CODE_KEYS = {
    UNSAFE_SVG: "appearance.upload.unsafeSvg",
    DUPLICATE_IMAGE: "appearance.upload.duplicateImage",
    INVALID_MIME_TYPE: "appearance.upload.invalidMimeType",
} as const;

function isUploadCode(code: unknown): code is keyof typeof UPLOAD_CODE_KEYS {
    return typeof code === "string" && Object.hasOwn(UPLOAD_CODE_KEYS, code);
}

export function resolveUploadError(
    data: unknown,
    t: (key: string) => string
): string | null {
    if (data === undefined || data === null) return null;
    if (typeof data === "object") {
        const { success, code } = data as { success?: boolean; code?: unknown };
        if (success !== false) return null;
        return t(
            isUploadCode(code)
                ? UPLOAD_CODE_KEYS[code]
                : "appearance.upload.failed"
        );
    }
    return t("appearance.upload.failedLarge");
}
