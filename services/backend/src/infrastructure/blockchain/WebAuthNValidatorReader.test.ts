import { addresses, legacyKernelAddresses } from "@frak-labs/app-essentials";
import type { Address, Hex } from "viem";
import { beforeEach, describe, expect, it } from "vitest";
import { viemActionsMocks } from "../../../test/mock";
import { WebAuthNValidatorReader } from "./WebAuthNValidatorReader";

const WALLET = "0x1234567890abcdef1234567890abcdef12345678" as Address;
const ID_HASH = `0x${"11".repeat(32)}` as Hex;
const PUBKEY = { x: 5n, y: 6n };

function mockChain(defaultValidator: Address | Error, code: Hex = "0x6001") {
    viemActionsMocks.getCode.mockResolvedValue(code as never);
    viemActionsMocks.readContract.mockImplementation((async (
        _client: unknown,
        args: { functionName: string }
    ) => {
        if (args.functionName === "getDefaultValidator") {
            if (defaultValidator instanceof Error) throw defaultValidator;
            return defaultValidator;
        }
        return [ID_HASH, PUBKEY];
    }) as never);
}

function lastPasskeyReadAddress() {
    const call = viemActionsMocks.readContract.mock.calls.find(
        ([, args]) =>
            (args as { functionName: string }).functionName === "getPasskey"
    ) as unknown as [unknown, { address: Address }] | undefined;
    return call?.[1].address;
}

describe("WebAuthNValidatorReader.getPasskey", () => {
    const reader = new WebAuthNValidatorReader();
    const params = { smartWallet: WALLET, authenticatorId: "cred" };

    beforeEach(() => {
        viemActionsMocks.getCode.mockReset();
        viemActionsMocks.readContract.mockReset();
    });

    it("returns null for an undeployed wallet without reading the validator", async () => {
        viemActionsMocks.getCode.mockResolvedValue("0x" as never);

        await expect(reader.getPasskey(params)).resolves.toBeNull();
        expect(viemActionsMocks.readContract).not.toHaveBeenCalled();
    });

    it("reads the legacy validator when the wallet still signs through it", async () => {
        mockChain(legacyKernelAddresses.webAuthNValidator);

        await expect(reader.getPasskey(params)).resolves.toEqual(PUBKEY);
        expect(lastPasskeyReadAddress()).toBe(
            legacyKernelAddresses.webAuthNValidator
        );
    });

    it("reads the patched validator once the wallet migrated", async () => {
        mockChain(addresses.webAuthNValidator);

        await expect(reader.getPasskey(params)).resolves.toEqual(PUBKEY);
        expect(lastPasskeyReadAddress()).toBe(addresses.webAuthNValidator);
    });

    it("returns null for an unknown default validator", async () => {
        mockChain("0x00000000000000000000000000000000000000aa");

        await expect(reader.getPasskey(params)).resolves.toBeNull();
        expect(lastPasskeyReadAddress()).toBeUndefined();
    });

    it("propagates RPC errors instead of reporting not deployed", async () => {
        mockChain(new Error("rpc down"));

        await expect(reader.getPasskey(params)).rejects.toThrow("rpc down");
    });

    it("returns null when the credential is not registered", async () => {
        mockChain(addresses.webAuthNValidator);
        viemActionsMocks.readContract.mockImplementation((async (
            _client: unknown,
            args: { functionName: string }
        ) =>
            args.functionName === "getDefaultValidator"
                ? addresses.webAuthNValidator
                : [`0x${"00".repeat(32)}`, { x: 0n, y: 0n }]) as never);

        await expect(reader.getPasskey(params)).resolves.toBeNull();
    });
});
