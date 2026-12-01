import { t } from "@backend-utils";
import { getSchemaValidator } from "elysia";
import { describe, expect, it } from "vitest";
import { WalletSdkTokenDto } from "../../../src/domain/auth/models/WalletSessionDto";

/** Mirrors `buildJwtContext`'s validator: the schema plus the JWT-spec claims. */
describe("SDK JWT identity group claim", () => {
    const validator = getSchemaValidator(WalletSdkTokenDto, {
        modules: t.Module({}),
        validators: [
            t.Object({
                iss: t.Optional(t.String()),
                sub: t.Optional(t.String()),
                exp: t.Optional(t.Number()),
                iat: t.Optional(t.Number()),
            }),
        ],
    });
    const payload = {
        address: "0x1111111111111111111111111111111111111111",
        scopes: ["interaction"],
        sub: "0x1111111111111111111111111111111111111111",
        iss: "frak.id",
    };

    it("accepts a token carrying the identity group", () => {
        expect(
            validator.Check({ ...payload, identityGroupId: "group-1" })
        ).toBe(true);
    });

    it("still accepts a token minted before the claim existed", () => {
        expect(validator.Check(payload)).toBe(true);
    });

    it("rejects a non-string identity group", () => {
        expect(validator.Check({ ...payload, identityGroupId: 42 })).toBe(
            false
        );
    });
});
