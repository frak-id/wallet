// The only nginx behaviour worth reproducing: these paths are their own
// documents, not SPA routes.
const ENTRYPOINTS: Record<string, string> = {
    "/sharing": "sharing.html",
    "/install": "install.html",
    "/i": "install.html",
};

/** The `dist/` file nginx serves for `pathname`, or null when the path escapes `dist`. */
export function standaloneFile(dist: URL, pathname: string): URL | null {
    const entry = ENTRYPOINTS[pathname.replace(/\/$/, "")];
    if (entry) return new URL(entry, dist);
    // `new URL` normalises rather than throwing, so `%2e%2e` resolves outside
    // `dist/`. Browsers collapse that before it is sent, but this is the only
    // thing standing between a raw client and the repo.
    const url = new URL(`.${pathname}`, dist);
    return url.href.startsWith(dist.href) ? url : null;
}

/** Whether nginx serves `pathname` as one of the standalone documents. */
export const isStandaloneEntry = (pathname: string) =>
    pathname.replace(/\/$/, "") in ENTRYPOINTS;
