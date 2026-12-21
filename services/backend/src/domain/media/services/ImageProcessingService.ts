import { HttpError } from "@backend-utils";
import {
    type DownscaleVariant,
    generateWebpVariants,
    type ImageType,
    imageTypeConfigs,
} from "./imageVariants";
import { assertSafeSvg } from "./svgSafety";

export type { ImageType } from "./imageVariants";

type ProcessedImage = {
    contentType: string; // 'image/webp' or 'image/svg+xml'
    canonical: Buffer; // the {type}.{ext} object: lg webp, or the original for svg
    downscales: { size: DownscaleVariant; buffer: Buffer }[]; // [] for svg
};

// Image validation errors are surfaced as 400 HttpError instances so Elysia
// returns a typed `t.ErrorResponse` body without bespoke handler wiring.

/**
 * Service for validating and processing merchant images
 *  - SVGs are stored as-is once they pass the active-content allowlist
 *  - Raster images are validated, and resized into sm/md/lg WebP variants
 */
export class ImageProcessingService {
    /**
     * Process an uploaded image file
     *  @throws {HttpError} (400) if the image doesn't meet constraints
     */
    async process(file: File, type: ImageType): Promise<ProcessedImage> {
        const arrayBuffer = await file.arrayBuffer();
        const inputBuffer = Buffer.from(arrayBuffer);

        // SVG passthrough — already vector, no validation on dimensions
        if (file.type === "image/svg+xml") {
            assertSafeSvg(inputBuffer);
            return {
                contentType: "image/svg+xml",
                canonical: inputBuffer,
                downscales: [],
            };
        }

        const constraints = imageTypeConfigs[type];

        // Read metadata to validate dimensions before processing. A format Bun
        // cannot decode rejects here, so the catch keeps it a 400 rather than a 500.
        const { width, height } = await new Bun.Image(inputBuffer)
            .metadata()
            .catch(() => {
                throw HttpError.badRequest(
                    "INVALID_IMAGE",
                    "Could not read image dimensions"
                );
            });

        // Check minimum size
        if (width < constraints.minWidth || height < constraints.minHeight) {
            throw HttpError.badRequest(
                "IMAGE_TOO_SMALL",
                `Image must be at least ${constraints.minWidth}×${constraints.minHeight}px (got ${width}×${height}px)`
            );
        }

        // Check aspect ratio
        const ratio = width / height;
        if (ratio < constraints.minRatio || ratio > constraints.maxRatio) {
            const minLabel = formatRatio(constraints.minRatio);
            const maxLabel = formatRatio(constraints.maxRatio);
            throw HttpError.badRequest(
                "INVALID_ASPECT_RATIO",
                `Image aspect ratio must be between ${minLabel} and ${maxLabel} (got ${formatRatio(ratio)})`
            );
        }

        const { sm, md, lg } = await generateWebpVariants(inputBuffer, type);

        return {
            contentType: "image/webp",
            canonical: lg,
            downscales: [
                { size: "sm", buffer: sm },
                { size: "md", buffer: md },
            ],
        };
    }
}

/**
 * Format a ratio as a human-readable string (e.g. 1.5 → "3:2")
 */
function formatRatio(ratio: number): string {
    // Try common ratios first for clean display
    const knownRatios: [number, string][] = [
        [0.5, "1:2"],
        [1, "1:1"],
        [1.5, "3:2"],
        [1.6, "16:10"],
        [16 / 9, "16:9"],
        [2, "2:1"],
        [3, "3:1"],
        [4, "4:1"],
    ];

    for (const [value, label] of knownRatios) {
        if (Math.abs(ratio - value) < 0.05) return label;
    }

    return `${ratio.toFixed(1)}:1`;
}
