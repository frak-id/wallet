import type { CurrentGameResponse } from "@frak-labs/backend-elysia/domain/game/schemas";
import type { DefaultTranslationKey } from "@frak-labs/wallet-shared/types";
import { TICKET_AMOUNTS } from "@/module/game/utils/ticketAmounts";

type Me = Pick<
    CurrentGameResponse["me"],
    "ticketsBySource" | "eligible" | "instagram"
>;

export type MissionStatus = "done" | "todo" | "gate";

export type MissionRoute =
    | "/profile/instagram"
    | "/profile/referral/share"
    | "/explorer";

/** A copy key and its interpolation values: the view translates, tests stay locale-free. */
export type MissionText = {
    key: DefaultTranslationKey;
    values?: Record<string, number>;
    /** Sub-phrases the view translates and joins into the `parts` value. */
    parts?: MissionText[];
};

type MissionBase = {
    status: MissionStatus;
    title: DefaultTranslationKey;
    hint: MissionText;
    /** Tickets one occurrence is worth. */
    reward: number;
    /** Tickets this mission has brought so far. */
    earned: number;
};

export type Mission = MissionBase &
    (
        | { id: "join"; route?: undefined }
        | {
              id: "instagram" | "friend" | "purchase";
              route?: MissionRoute;
          }
    );

/** Tickets one occurrence of each mission is worth: what its badge promises. */
export const MISSION_REWARDS = {
    join: TICKET_AMOUNTS.join,
    instagram: TICKET_AMOUNTS.instagramCertified,
    friend: TICKET_AMOUNTS.referredSignup,
    purchase: TICKET_AMOUNTS.purchase,
} as const satisfies Record<Mission["id"], number>;

/** Each mission's title before any progress; instagram's is the one shown while nothing is linked. */
export const MISSION_TITLES = {
    join: "game.page.missions.join.title",
    instagram: "game.page.missions.instagram.none.title",
    friend: "game.page.missions.friend.title",
    purchase: "game.page.missions.purchase.title",
} as const satisfies Record<Mission["id"], DefaultTranslationKey>;

function instagramOf({ instagram, eligible }: Me): Mission {
    const reward = MISSION_REWARDS.instagram;
    const base = { id: "instagram", reward, earned: 0 } as const;
    const route = "/profile/instagram";
    if (instagram === "certified" && eligible) {
        return {
            ...base,
            status: "done",
            earned: reward,
            title: "game.page.missions.instagram.certified.title",
            hint: { key: "game.page.missions.instagram.certified.hint" },
        };
    }
    if (instagram === "declared") {
        return {
            ...base,
            status: "todo",
            route,
            title: "game.page.missions.instagram.declared.title",
            hint: {
                key: "game.page.missions.instagram.declared.hint",
                values: { count: reward },
            },
        };
    }
    const notFollowing = instagram === "certified";
    return {
        ...base,
        status: "gate",
        route,
        title: notFollowing
            ? "game.page.missions.instagram.notFollowing.title"
            : MISSION_TITLES.instagram,
        hint: {
            key: notFollowing
                ? "game.page.missions.instagram.notFollowing.hint"
                : "game.page.missions.instagram.none.hint",
        },
    };
}

function friendOf({ ticketsBySource: t }: Me): Mission {
    const earned = t.referredSignup + t.brandShare;
    const withCode = t.referredSignup / TICKET_AMOUNTS.referredSignup;
    const viaBrand = t.brandShare / TICKET_AMOUNTS.brandShare;
    const parts: MissionText[] = [];
    if (withCode > 0) {
        parts.push({
            key: "game.page.missions.friend.withCode",
            values: { count: withCode },
        });
    }
    if (viaBrand > 0) {
        parts.push({
            key: "game.page.missions.friend.viaBrand",
            values: { count: viaBrand },
        });
    }
    return {
        id: "friend",
        status: earned > 0 ? "done" : "todo",
        route: "/profile/referral/share",
        title: MISSION_TITLES.friend,
        hint:
            earned > 0
                ? { key: "game.page.missions.friend.hintEarned", parts }
                : { key: "game.page.missions.friend.hint" },
        reward: MISSION_REWARDS.friend,
        earned,
    };
}

function purchaseOf({ ticketsBySource: t }: Me): Mission {
    const amount = MISSION_REWARDS.purchase;
    const earned = t.purchase + t.referredPurchase;
    const own = t.purchase / TICKET_AMOUNTS.purchase;
    const friends = t.referredPurchase / TICKET_AMOUNTS.referredPurchase;
    const parts: MissionText[] = [];
    if (own > 0) {
        parts.push({
            key: "game.page.missions.purchase.own",
            values: { count: own },
        });
    }
    if (friends > 0) {
        parts.push({
            key: "game.page.missions.purchase.friends",
            values: { count: friends },
        });
    }
    return {
        id: "purchase",
        status: earned > 0 ? "done" : "todo",
        route: "/explorer",
        title: MISSION_TITLES.purchase,
        hint:
            earned > 0
                ? {
                      key: "game.page.missions.purchase.hintEarned",
                      parts,
                      values: { amount },
                  }
                : { key: "game.page.missions.purchase.hint" },
        reward: amount,
        earned,
    };
}

/** The four ways to earn tickets, in display order, each with where it stands. */
export function missionsOf(me: Me): Mission[] {
    return [
        {
            id: "join",
            status: "done",
            title: MISSION_TITLES.join,
            hint: { key: "game.page.missions.join.hint" },
            reward: MISSION_REWARDS.join,
            earned: MISSION_REWARDS.join,
        },
        instagramOf(me),
        friendOf(me),
        purchaseOf(me),
    ];
}

export const missionsDone = (missions: Mission[]) =>
    missions.filter((mission) => mission.status === "done").length;

/** The missions not done yet, the gate locking the tickets first. */
export const missionsToDo = (missions: Mission[]) =>
    missions
        .filter((mission) => mission.status !== "done")
        .sort(
            (a, b) => Number(b.status === "gate") - Number(a.status === "gate")
        );

/** Missions that pay again on every occurrence, so they stay listed once done. */
const REPEATABLE: readonly Mission["id"][] = ["friend", "purchase"];

/** The game page's rows: the missions left to do, then the done ones every new friend or purchase still adds to. */
export const missionsListed = (missions: Mission[]) => [
    ...missionsToDo(missions),
    ...missions.filter(
        (mission) =>
            mission.status === "done" && REPEATABLE.includes(mission.id)
    ),
];

/** The step to do now: the gate locking the tickets first, else the first not done. */
export const nextMissionOf = (missions: Mission[]) =>
    missionsToDo(missions).at(0);
