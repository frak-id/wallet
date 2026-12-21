import { createFileRoute } from "@tanstack/react-router";
import { DataLoadError } from "@/module/common/component/RouteError";
import { queryClient } from "@/module/common/provider/RootProvider";
import { sdkActivityQueryOptions } from "@/module/internal/api";
import { SdkActivitySection } from "@/module/internal/component/SdkActivitySection";

export const Route = createFileRoute("/_restricted/internal/sdk-activity")({
    loader: () => queryClient.ensureQueryData(sdkActivityQueryOptions()),
    component: SdkActivitySection,
    errorComponent: (props) => (
        <DataLoadError {...props} resourceName="SDK activity" />
    ),
});
