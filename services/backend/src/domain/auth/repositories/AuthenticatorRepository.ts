import {
    getBannedAuthenticatorIds,
    getLibsqlDb,
} from "@backend-infrastructure";
import { eq } from "drizzle-orm";
import { getAddress } from "viem";
import { authenticatorsTable } from "../db/schema";
import type { AuthenticatorDocument } from "../models/dto/AuthenticatorDocument";

/**
 * Credential-only repository for the libSQL `authenticators` table. Binding
 * lookups (credential → wallet, per chain, per env) now live on
 * `WalletBindingRepository` against postgres.
 */
export class AuthenticatorRepository {
    /**
     * Get an authenticator by credential id. The returned `smartWalletAddress`
     * is the legacy denormalised value from the row — kept for back-fill
     * consumption and for register fallbacks. Live wallet resolution must go
     * through `WalletBindingRepository.getActiveBinding` instead.
     */
    public async getByCredentialId(
        credentialId: string
    ): Promise<AuthenticatorDocument | null> {
        const banned = await getBannedAuthenticatorIds();
        if (banned.has(credentialId)) return null;

        const db = getLibsqlDb();
        const [row] = await db
            .select()
            .from(authenticatorsTable)
            .where(eq(authenticatorsTable.id, credentialId));

        if (!row) return null;

        return {
            _id: row.id,
            smartWalletAddress:
                row.smartWalletAddress as AuthenticatorDocument["smartWalletAddress"],
            userAgent: row.userAgent,
            publicKey: {
                x: row.publicKeyX as AuthenticatorDocument["publicKey"]["x"],
                y: row.publicKeyY as AuthenticatorDocument["publicKey"]["y"],
            },
            credentialPublicKey: row.credentialPublicKey,
            counter: row.counter,
            credentialDeviceType:
                row.credentialDeviceType as AuthenticatorDocument["credentialDeviceType"],
            credentialBackedUp: row.credentialBackedUp,
            transports: row.transports as AuthenticatorDocument["transports"],
        };
    }

    /**
     * Insert a new credential. Returns `false`, leaving the row untouched,
     * when the credential id already exists or is banned.
     *
     * Writes only the credential row (libSQL). The corresponding postgres
     * wallet binding is seeded by the register route via
     * `WalletBindingRepository.seedInitialBinding` so it lands on the right
     * environment.
     */
    public async createAuthenticator(
        authenticator: AuthenticatorDocument
    ): Promise<boolean> {
        const banned = await getBannedAuthenticatorIds();
        if (banned.has(authenticator._id)) return false;

        const db = getLibsqlDb();
        const insertedRows = await db
            .insert(authenticatorsTable)
            .values({
                id: authenticator._id,
                smartWalletAddress: authenticator.smartWalletAddress
                    ? getAddress(authenticator.smartWalletAddress)
                    : undefined,
                userAgent: authenticator.userAgent,
                publicKeyX: authenticator.publicKey.x,
                publicKeyY: authenticator.publicKey.y,
                credentialPublicKey: authenticator.credentialPublicKey,
                counter: authenticator.counter,
                credentialDeviceType: authenticator.credentialDeviceType,
                credentialBackedUp: authenticator.credentialBackedUp,
                transports: authenticator.transports,
            })
            .onConflictDoNothing()
            .returning();

        return insertedRows.length > 0;
    }
}
