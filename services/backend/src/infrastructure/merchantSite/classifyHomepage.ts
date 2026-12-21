const FRAK_MARKERS = {
    cdnLoaderScript: /\bsdk(?:-dev)?\.frak\.id\\?\/(?:components|loader)\.js/i,
    jsdelivrComponentsScript:
        /cdn\.jsdelivr\.net\\?\/npm\\?\/@frak-labs\\?\/components@[^/\s"']+\\?\/cdn\\?\/components\.js/i,
    frakSetupAssignment: /\bFrakSetup\s*=(?!=)/,
    frakElement: /<frak-[a-z][a-z0-9-]*[\s/>]/i,
} satisfies Record<string, RegExp>;

export function classifyHomepage(html: string): "found" | "missing" {
    return Object.values(FRAK_MARKERS).some((marker) => marker.test(html))
        ? "found"
        : "missing";
}
