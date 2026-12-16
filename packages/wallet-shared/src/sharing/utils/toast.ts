import { lazy } from "react";

/** sonner is fetched after boot: nothing toasts before a share or a copy. Render it under a `Suspense`. */
export const LazyToaster = lazy(() =>
    import("sonner").then(({ Toaster }) => ({ default: Toaster }))
);

export function toastSuccess(message: string): void {
    void import("sonner")
        .then(({ toast }) => toast.success(message))
        // Cosmetic only: a chunk that fails to load must not surface as an error.
        .catch(() => undefined);
}
