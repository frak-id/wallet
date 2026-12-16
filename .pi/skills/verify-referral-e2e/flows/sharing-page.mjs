import { collectRewardCode } from "../scripts/lib.mjs";

export const meta = { device: "Pixel 7", persona: "referee" };

export default async function sharingPage(ctx) {
    const link = ctx.link ?? ctx.from?.created.sharingLinks.at(-1);
    if (!link)
        throw new Error("needs --link <sharing url> or --from <checkout run>");
    await collectRewardCode(ctx, link);
}
