import { createRouter } from "@tanstack/react-router";
import { NotFound } from "@/module/common/component/NotFound";
import { PendingLoader } from "@/module/common/component/PendingLoader";
import { captureRouteError } from "@/module/common/utils/analytics";

// Import the generated route tree
import { routeTree } from "./routeTree.gen";

// Create a new router instance
export const getRouter = () => {
    const router = createRouter({
        routeTree,
        scrollRestoration: true,
        // On hover: "render" downloaded every sidebar route and ran its loader at first paint.
        defaultPreload: "intent",
        defaultPreloadStaleTime: 0,
        defaultPendingMinMs: 500,
        defaultPendingComponent: PendingLoader,
        defaultNotFoundComponent: NotFound,
        defaultOnCatch: captureRouteError,
    });

    return router;
};
