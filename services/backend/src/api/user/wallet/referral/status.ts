import { t } from "@backend-utils";
import { Elysia, status } from "elysia";
import { AttributionContext } from "../../../../domain/attribution/context";
import { ReferralCodeContext } from "../../../../domain/referral-code";
import { RewardsContext } from "../../../../domain/rewards/context";
import { identityContext } from "../../../middleware/identity";

/**
 * Referral status of the authenticated wallet: owned code plus merchant and
 * cross-merchant referrers (`merchantId` is optional and adds the former).
 * `frakReferral` is set while the user has no cross-merchant referrer and
 * lists the merchants where the welcome bonus is claimed.
 */
export const referralStatusRoute = new Elysia().use(identityContext).get(
    "/status",
    async ({ identityGroupId, query }) => {
        if (!identityGroupId) return status(401, "Unauthorized");
        const [ownedCode, crossMerchantLink, merchantLink] = await Promise.all([
            ReferralCodeContext.services.referralCode.findActiveByOwner(
                identityGroupId
            ),
            AttributionContext.repositories.referralLink.findByReferee({
                merchantId: null,
                refereeIdentityGroupId: identityGroupId,
                scope: "cross_merchant",
            }),
            query.merchantId
                ? AttributionContext.repositories.referralLink.findByReferee({
                      merchantId: query.merchantId,
                      refereeIdentityGroupId: identityGroupId,
                      scope: "merchant",
                  })
                : Promise.resolve(null),
        ]);

        // Resolve the 6-char code string for code-redemption referrers.
        // `source='link'` referrers (shared-link clicks) carry no code.
        // `findById` skips the `revoked_at` filter so a referrer who has
        // since rotated their code still renders the original string.
        const [crossMerchantCode, merchantCode, claimedMerchantIds] =
            await Promise.all([
                crossMerchantLink?.sourceData?.type === "code"
                    ? ReferralCodeContext.repositories.referralCode.findById(
                          crossMerchantLink.sourceData.codeId
                      )
                    : Promise.resolve(null),
                merchantLink?.sourceData?.type === "code"
                    ? ReferralCodeContext.repositories.referralCode.findById(
                          merchantLink.sourceData.codeId
                      )
                    : Promise.resolve(null),
                crossMerchantLink
                    ? Promise.resolve([])
                    : RewardsContext.repositories.assetLog.findLiveWelcomeBonusMerchantIds(
                          identityGroupId
                      ),
            ]);

        return {
            ownedCode: ownedCode
                ? {
                      code: ownedCode.code,
                      createdAt: ownedCode.createdAt.toISOString(),
                  }
                : null,
            crossMerchantReferrer: crossMerchantLink
                ? {
                      code: crossMerchantCode?.code ?? null,
                      since: crossMerchantLink.createdAt.toISOString(),
                  }
                : null,
            frakReferral: crossMerchantLink ? null : { claimedMerchantIds },
            merchantReferrer: merchantLink?.merchantId
                ? {
                      code: merchantCode?.code ?? null,
                      merchantId: merchantLink.merchantId,
                      since: merchantLink.createdAt.toISOString(),
                  }
                : null,
        };
    },
    {
        withAuthedIdentity: true,
        query: t.Object({
            merchantId: t.Optional(t.String({ format: "uuid" })),
        }),
        response: {
            401: t.String(),
            200: t.Object({
                ownedCode: t.Union([
                    t.Object({
                        code: t.String(),
                        createdAt: t.String(),
                    }),
                    t.Null(),
                ]),
                crossMerchantReferrer: t.Union([
                    t.Object({
                        code: t.Union([t.String(), t.Null()]),
                        since: t.String(),
                    }),
                    t.Null(),
                ]),
                frakReferral: t.Union([
                    t.Object({
                        claimedMerchantIds: t.Array(t.String()),
                    }),
                    t.Null(),
                ]),
                merchantReferrer: t.Union([
                    t.Object({
                        code: t.Union([t.String(), t.Null()]),
                        merchantId: t.String(),
                        since: t.String(),
                    }),
                    t.Null(),
                ]),
            }),
        },
    }
);
