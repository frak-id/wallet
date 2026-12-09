import { and, asc, desc, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { db } from "../../../infrastructure/persistence/postgres";
import { type GameInsert, type GameSelect, gamesTable } from "../db/schema";
import type { GameStatus } from "../schemas";
import { isGameOpen } from "../utils";

export class GameRepository {
    async create(game: GameInsert): Promise<GameSelect> {
        const [created] = await db.insert(gamesTable).values(game).returning();
        if (!created) throw new Error("Failed to create game");
        return created;
    }

    async findById(id: string): Promise<GameSelect | null> {
        const [game] = await db
            .select()
            .from(gamesTable)
            .where(eq(gamesTable.id, id))
            .limit(1);
        return game ?? null;
    }

    async findByIds(ids: string[]): Promise<GameSelect[]> {
        if (ids.length === 0) return [];
        return db.select().from(gamesTable).where(inArray(gamesTable.id, ids));
    }

    /** Games whose end falls in `(after, upTo]`, paused ones included. */
    async findEndedBetween(after: Date, upTo: Date): Promise<GameSelect[]> {
        return db
            .select()
            .from(gamesTable)
            .where(
                and(gt(gamesTable.endsAt, after), lte(gamesTable.endsAt, upTo))
            )
            .orderBy(asc(gamesTable.endsAt));
    }

    async findByReferralCodeId(
        referralCodeId: string
    ): Promise<GameSelect | null> {
        const [game] = await db
            .select()
            .from(gamesTable)
            .where(eq(gamesTable.referralCodeId, referralCodeId))
            .limit(1);
        return game ?? null;
    }

    /** Open games, the one closing first first. */
    async findOpen(now: Date): Promise<GameSelect[]> {
        const unfinished = await db
            .select()
            .from(gamesTable)
            .where(gt(gamesTable.endsAt, now))
            .orderBy(asc(gamesTable.endsAt));
        return unfinished.filter((game) => isGameOpen(game, now));
    }

    async findCurrent(now: Date): Promise<GameSelect | null> {
        const [first] = await this.findOpen(now);
        return first ?? null;
    }

    async list(): Promise<GameSelect[]> {
        return db.select().from(gamesTable).orderBy(desc(gamesTable.startsAt));
    }

    async setStatus(
        referralCodeId: string,
        status: GameStatus
    ): Promise<GameSelect | null> {
        const [game] = await db
            .update(gamesTable)
            .set({ status, updatedAt: new Date() })
            .where(eq(gamesTable.referralCodeId, referralCodeId))
            .returning();
        return game ?? null;
    }

    /** Stamps `announced_at` once, on an open game: `null` otherwise, so two clicks send one push. */
    async markAnnounced(id: string, at: Date): Promise<GameSelect | null> {
        const [game] = await db
            .update(gamesTable)
            .set({ announcedAt: at, updatedAt: at })
            .where(
                and(
                    eq(gamesTable.id, id),
                    isNull(gamesTable.announcedAt),
                    eq(gamesTable.status, "active"),
                    lte(gamesTable.startsAt, at),
                    gt(gamesTable.endsAt, at)
                )
            )
            .returning();
        return game ?? null;
    }
}
