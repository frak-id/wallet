import { describe, expect, it } from "vitest";
import {
    classifyWebauthnError,
    isAuthenticatorAlreadyRegistered,
    isReportableWebauthnError,
    isUserCancellation,
    parseNativeWebauthnError,
    webauthnErrorContext,
} from "./errors";

const ANDROID_NOT_ALLOWED = "androidx.credentials.TYPE_NOT_ALLOWED_ERROR";

function androidEnvelope(type: string | undefined, message: string): string {
    return JSON.stringify(type ? { type, message } : { message });
}

/** ox wraps a `createFn`/`getFn` throw in CreateFailedError/SignFailedError with `.cause`. */
function oxWrapped(name: string, cause: Error): Error {
    const err = new Error("Failed to request credential.");
    err.name = name;
    err.cause = cause;
    return err;
}

/** Web path: a real DOMException-shaped error surfaced as the ox `.cause`. */
function webError(name: string, message = "dom"): Error {
    return oxWrapped("Authentication.SignFailedError", domError(name, message));
}

function domError(name: string, message: string): Error {
    const err = new Error(message);
    err.name = name;
    return err;
}

/** Native path: bridge normalises the reject → plain Error(.name/.gpsCode), then ox wraps. */
function nativeError(raw: string): Error {
    const { name, gpsCode, message } = parseNativeWebauthnError(raw);
    const e = new Error(message) as Error & { gpsCode?: string };
    if (name) e.name = name;
    if (gpsCode) e.gpsCode = gpsCode;
    return oxWrapped("Registration.CreateFailedError", e);
}

describe("parseNativeWebauthnError", () => {
    it("extracts name + gpsCode from an Android create-path envelope", () => {
        const parsed = parseNativeWebauthnError(
            androidEnvelope(
                ANDROID_NOT_ALLOWED,
                "[50162] Can't find proper key to decrypt the private key"
            )
        );
        expect(parsed.name).toBe("NotAllowedError");
        expect(parsed.gpsCode).toBe("50162");
    });

    it("maps a bare iOS DOMException-name reject", () => {
        expect(parseNativeWebauthnError("NotAllowedError").name).toBe(
            "NotAllowedError"
        );
        expect(parseNativeWebauthnError("InvalidStateError").name).toBe(
            "InvalidStateError"
        );
    });

    it("leaves an opaque message unclassified", () => {
        const parsed = parseNativeWebauthnError("Missing 'options' parameter");
        expect(parsed.name).toBeUndefined();
        expect(parsed.gpsCode).toBeUndefined();
    });
});

describe("classifyWebauthnError — web DOMExceptions", () => {
    it.each([
        ["NotAllowedError", "cancelled", true],
        ["AbortError", "cancelled", true],
        ["InvalidStateError", "already-registered", false],
        ["ConstraintError", "no-screen-lock", true],
        ["NotSupportedError", "unsupported", false],
        ["SecurityError", "security", false],
        ["UnknownError", "unknown", true],
    ] as const)("maps %s → %s", (name, kind, retryable) => {
        const result = classifyWebauthnError(webError(name));
        expect(result.kind).toBe(kind);
        expect(result.retryable).toBe(retryable);
    });
});

describe("classifyWebauthnError — Android GPS", () => {
    it("classifies a [50162] create-path folsom failure as sync-failed", () => {
        const result = classifyWebauthnError(
            nativeError(
                androidEnvelope(
                    ANDROID_NOT_ALLOWED,
                    "[50162] Can't find proper key to decrypt the private key"
                )
            )
        );
        expect(result.kind).toBe("sync-failed");
        expect(result.gpsCode).toBe("50162");
        expect(result.name).toBe("NotAllowedError");
    });

    it("classifies the get-path folsom message (no code) as sync-failed", () => {
        const result = classifyWebauthnError(
            nativeError(
                androidEnvelope(
                    ANDROID_NOT_ALLOWED,
                    "Unsuccessful result from folsom activity."
                )
            )
        );
        expect(result.kind).toBe("sync-failed");
    });

    it("classifies [50166] / TYPE_CONSTRAINT as no-screen-lock", () => {
        expect(
            classifyWebauthnError(
                nativeError(
                    androidEnvelope(
                        undefined,
                        "[50166] Screen lock is missing."
                    )
                )
            ).kind
        ).toBe("no-screen-lock");
    });

    it("classifies [50157] excludeCredentials match as already-registered", () => {
        expect(
            classifyWebauthnError(
                nativeError(
                    androidEnvelope(
                        "androidx.credentials.TYPE_INVALID_STATE_ERROR",
                        "[50157] One of the excluded credentials exists on the local device."
                    )
                )
            ).kind
        ).toBe("already-registered");
    });

    it("classifies TYPE_NO_CREDENTIAL (no code) as no-credential", () => {
        expect(
            classifyWebauthnError(
                nativeError(
                    androidEnvelope(
                        "androidx.credentials.TYPE_NO_CREDENTIAL",
                        "No credentials available"
                    )
                )
            ).kind
        ).toBe("no-credential");
    });

    it("classifies a CredMan-path folsom decrypt failure (no [50xxx] prefix, no 'folsom' word) as sync-failed", () => {
        // Android 14+ Credential Manager strips the [50162] prefix; the decrypt
        // message is the only locale-stable signal left and must NOT fall to
        // cancelled — this is the production blind spot the fix targets.
        const result = classifyWebauthnError(
            nativeError(
                androidEnvelope(
                    ANDROID_NOT_ALLOWED,
                    "Can't find the proper key to decrypt the private key from WebauthnCredentialSpecifics."
                )
            )
        );
        expect(result.kind).toBe("sync-failed");
        expect(result.retryable).toBe(true);
        expect(result.gpsCode).toBeUndefined();
    });

    it("classifies TYPE_NO_CREATE_OPTIONS (no eligible provider) as unsupported", () => {
        expect(
            classifyWebauthnError(
                nativeError(
                    androidEnvelope(
                        "android.credentials.CreateCredentialException.TYPE_NO_CREATE_OPTIONS",
                        "No create options available."
                    )
                )
            ).kind
        ).toBe("unsupported");
    });

    it("classifies TYPE_INTERRUPTED as a retryable cancel", () => {
        const result = classifyWebauthnError(
            nativeError(
                androidEnvelope(
                    "android.credentials.GetCredentialException.TYPE_INTERRUPTED",
                    "The operation was interrupted."
                )
            )
        );
        expect(result.kind).toBe("cancelled");
        expect(result.retryable).toBe(true);
    });

    it("reports a provider-configuration failure as unknown", () => {
        const err = nativeError(
            androidEnvelope(
                "androidx.credentials.TYPE_CREATE_CREDENTIAL_PROVIDER_CONFIGURATION_EXCEPTION",
                "Missing credentials-play-services-auth dependency."
            )
        );
        expect(classifyWebauthnError(err).kind).toBe("unknown");
        expect(isReportableWebauthnError(err)).toBe(true);
    });

    it("falls an unmapped GPS code through to the DOMException signal instead of forcing unknown", () => {
        // [50118] SECURITY_ERR is not in GPS_KIND; the fall-through keeps it
        // classified as security via the TYPE_SECURITY_ERROR token.
        expect(
            classifyWebauthnError(
                nativeError(
                    androidEnvelope(
                        "androidx.credentials.TYPE_SECURITY_ERROR",
                        "[50118] Security policy violation."
                    )
                )
            ).kind
        ).toBe("security");
    });

    it("treats an unmapped NOT_ALLOWED GPS code as a soft cancel, not a reported bug", () => {
        // [50164] biometric error — environmental/transient, not developer-actionable.
        const err = nativeError(
            androidEnvelope(ANDROID_NOT_ALLOWED, "[50164] biometric error")
        );
        expect(classifyWebauthnError(err).kind).toBe("cancelled");
        expect(isReportableWebauthnError(err)).toBe(false);
    });
});

describe("classifyWebauthnError — iOS envelope", () => {
    // The iOS plugin maps the ASAuthorizationError code → a DOMException-name
    // `type` and surfaces the numeric code in the message as `[100x]`.
    const iosError = (type: string, code: number) =>
        nativeError(JSON.stringify({ type, message: `[${code}] failure` }));

    it("classifies .canceled (1001 → NotAllowedError) as cancelled", () => {
        expect(
            classifyWebauthnError(iosError("NotAllowedError", 1001)).kind
        ).toBe("cancelled");
    });

    it("classifies .matchedExcludedCredential (1006 → InvalidStateError) as already-registered", () => {
        expect(
            classifyWebauthnError(iosError("InvalidStateError", 1006)).kind
        ).toBe("already-registered");
    });

    it("classifies .notInteractive (1005) with the TYPE_NO_CREDENTIAL token as no-credential", () => {
        // With preferImmediatelyAvailableCredentials set, the iOS plugin maps
        // 1005 → a NotAllowedError envelope carrying the same locale-stable
        // TYPE_NO_CREDENTIAL token Android emits. The no-credential branch must
        // win over the NotAllowedError→cancelled fallback (branch ordering).
        const err = nativeError(
            JSON.stringify({
                type: "NotAllowedError",
                message: "[1005] TYPE_NO_CREDENTIAL notInteractive",
            })
        );
        const result = classifyWebauthnError(err);
        expect(result.kind).toBe("no-credential");
        expect(result.retryable).toBe(false);
        expect(result.name).toBe("NotAllowedError");
        // no-credential is an environment fact, not a developer bug — no report.
        expect(isReportableWebauthnError(err)).toBe(false);
    });

    it("classifies a bare .canceled 1001 (no token) as cancelled, guarding branch order", () => {
        // Without the flag, 1001 has no TYPE_NO_CREDENTIAL token and must stay
        // cancelled — the no-credential branch must not over-match on 1005 text.
        expect(
            classifyWebauthnError(iosError("NotAllowedError", 1001)).kind
        ).toBe("cancelled");
    });

    it("classifies flagged .canceled (1001 + TYPE_NO_CREDENTIAL token) as no-credential", () => {
        // Device-verified iOS behavior: with preferImmediatelyAvailableCredentials
        // set and no local passkey, Apple fires .canceled (1001) instantly — NOT
        // .notInteractive (1005). The plugin tags that 1001 with the
        // TYPE_NO_CREDENTIAL token (it tracks the flag per-request), which must
        // classify as no-credential so the /login self-heal runs instead of a
        // cancelled toast.
        const err = nativeError(
            JSON.stringify({
                type: "NotAllowedError",
                message: "[1001] TYPE_NO_CREDENTIAL preferImmediatelyAvailable",
            })
        );
        const result = classifyWebauthnError(err);
        expect(result.kind).toBe("no-credential");
        expect(result.retryable).toBe(false);
        expect(isReportableWebauthnError(err)).toBe(false);
    });

    it("classifies .failed (1004 → UnknownError) as a reported unknown, code stays out of gpsCode", () => {
        const err = iosError("UnknownError", 1004);
        const result = classifyWebauthnError(err);
        expect(result.kind).toBe("unknown");
        // 4-digit iOS code must never match the [5xxxx] GPS-code regex.
        expect(result.gpsCode).toBeUndefined();
        expect(isReportableWebauthnError(err)).toBe(true);
    });

    it("classifies a 1004 on a device with no passcode as an unreported no-screen-lock", () => {
        const err = nativeError(
            JSON.stringify({
                type: "UnknownError",
                message:
                    "[1004] The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1004.); deviceOwnerAuth=passcodeNotSet",
            })
        );
        const result = classifyWebauthnError(err);
        expect(result.kind).toBe("no-screen-lock");
        expect(result.retryable).toBe(true);
        expect(isReportableWebauthnError(err)).toBe(false);
    });

    it("classifies a 1010 on a device with no passcode as no-screen-lock", () => {
        const err = nativeError(
            JSON.stringify({
                type: "UnknownError",
                message:
                    "[1010] The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1010.); deviceOwnerAuth=passcodeNotSet",
            })
        );
        expect(classifyWebauthnError(err).kind).toBe("no-screen-lock");
        expect(isReportableWebauthnError(err)).toBe(false);
    });

    it("keeps a 1010 on a device with a passcode a reported unknown", () => {
        const err = nativeError(
            JSON.stringify({
                type: "UnknownError",
                message:
                    "[1010] The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1010.); deviceOwnerAuth=ok",
            })
        );
        expect(classifyWebauthnError(err).kind).toBe("unknown");
        expect(isReportableWebauthnError(err)).toBe(true);
    });

    it("keeps a 1004 carrying underlying-error detail a reported, retryable unknown", () => {
        const err = nativeError(
            JSON.stringify({
                type: "UnknownError",
                message:
                    "[1004] The operation couldn't be completed. (com.apple.AuthenticationServices.AuthorizationError error 1004.); underlying=ASCAuthorizationErrorDomain#6; deviceOwnerAuth=ok",
            })
        );
        const result = classifyWebauthnError(err);
        expect(result.kind).toBe("unknown");
        expect(result.retryable).toBe(true);
        expect(result.gpsCode).toBeUndefined();
        expect(result.message).toContain("[1004]");
        expect(isReportableWebauthnError(err)).toBe(true);
    });

    it("classifies a bare-string fatal precondition reject as unknown", () => {
        // Early native guards (missing options, no window) keep rejecting bare
        // strings — the JS bridge treats those as opaque.
        expect(
            classifyWebauthnError(
                nativeError("No active foreground window for WebAuthn")
            ).kind
        ).toBe("unknown");
    });
});

const POLICY_DENIAL =
    "The 'publickey-credentials-get' feature is not enabled in this document. Permissions Policy may be used to delegate Web Authentication capabilities to cross-origin child frames.";

describe("classifyWebauthnError — permissions policy", () => {
    it("classifies the denial as permissions-policy, beating the cancelled fallback", () => {
        const err = webError("NotAllowedError", POLICY_DENIAL);
        const result = classifyWebauthnError(err);
        expect(result.kind).toBe("permissions-policy");
        expect(result.retryable).toBe(false);
        expect(isReportableWebauthnError(err)).toBe(true);
        expect(isUserCancellation(err)).toBe(false);
    });

    it("classifies the create-token denial the same way", () => {
        expect(
            classifyWebauthnError(
                webError(
                    "NotAllowedError",
                    POLICY_DENIAL.replace(
                        "publickey-credentials-get",
                        "publickey-credentials-create"
                    )
                )
            ).kind
        ).toBe("permissions-policy");
    });

    it("requires both signals: a non-WebAuthn policy denial stays out of the bucket", () => {
        expect(
            classifyWebauthnError(
                webError(
                    "NotAllowedError",
                    "The 'camera' feature is not enabled in this document."
                )
            ).kind
        ).toBe("cancelled");
    });

    it("requires both signals: incidental token prose stays cancelled", () => {
        expect(
            classifyWebauthnError(
                webError(
                    "NotAllowedError",
                    "The request was cancelled while handling publickey-credentials-get"
                )
            ).kind
        ).toBe("cancelled");
    });

    it("keeps SecurityError ahead of the policy bucket", () => {
        expect(
            classifyWebauthnError(webError("SecurityError", POLICY_DENIAL)).kind
        ).toBe("security");
    });

    it("exposes the kind as an analytics breadcrumb", () => {
        expect(
            webauthnErrorContext(webError("NotAllowedError", POLICY_DENIAL))
        ).toEqual({
            webauthn_error_kind: "permissions-policy",
            webauthn_error_name: "NotAllowedError",
            gps_code: undefined,
            webauthn_retryable: false,
        });
    });
});

describe("classifier-derived predicates", () => {
    it("isUserCancellation only matches cancellations", () => {
        expect(isUserCancellation(webError("NotAllowedError"))).toBe(true);
        expect(
            isUserCancellation(
                nativeError(
                    androidEnvelope(ANDROID_NOT_ALLOWED, "[50162] folsom")
                )
            )
        ).toBe(false);
    });

    it("isAuthenticatorAlreadyRegistered matches InvalidStateError and a 409", () => {
        expect(
            isAuthenticatorAlreadyRegistered(webError("InvalidStateError"))
        ).toBe(true);
        expect(isAuthenticatorAlreadyRegistered({ status: 409 })).toBe(true);
        expect(isAuthenticatorAlreadyRegistered({ status: 400 })).toBe(false);
        expect(
            isAuthenticatorAlreadyRegistered(webError("NotAllowedError"))
        ).toBe(false);
    });

    it("isReportableWebauthnError only flags developer-actionable kinds", () => {
        expect(isReportableWebauthnError(webError("UnknownError"))).toBe(true);
        expect(isReportableWebauthnError(webError("SecurityError"))).toBe(true);
        expect(isReportableWebauthnError(webError("NotSupportedError"))).toBe(
            true
        );
        expect(
            isReportableWebauthnError(
                webError("NotAllowedError", POLICY_DENIAL)
            )
        ).toBe(true);
        expect(isReportableWebauthnError(webError("NotAllowedError"))).toBe(
            false
        );
        expect(
            isReportableWebauthnError(
                nativeError(
                    androidEnvelope(ANDROID_NOT_ALLOWED, "[50162] folsom")
                )
            )
        ).toBe(false);
    });
});

describe("webauthnErrorContext", () => {
    it("exposes the breadcrumb fields for analytics", () => {
        const context = webauthnErrorContext(
            nativeError(androidEnvelope(ANDROID_NOT_ALLOWED, "[50162] folsom"))
        );
        expect(context).toEqual({
            webauthn_error_kind: "sync-failed",
            webauthn_error_name: "NotAllowedError",
            gps_code: "50162",
            webauthn_retryable: true,
        });
    });
});
