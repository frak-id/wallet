import type { SdkPageCheckResult } from "../../domain/merchant/sdkActivity";
import { classifyHomepage } from "./classifyHomepage";
import { fetchPublicPage, type PublicPageDeps } from "./fetchPublicPage";

export async function checkMerchantHomepage(
    domain: string,
    deps?: PublicPageDeps
): Promise<SdkPageCheckResult> {
    const html = await fetchPublicPage(`https://${domain.trim()}/`, deps);
    return html === null ? "unreachable" : classifyHomepage(html);
}
