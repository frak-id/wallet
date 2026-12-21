import { describe, expect, it, vi } from "vitest";
import type { NotificationEvent } from "../domain/notifications/events";
import { NotificationOrchestrator } from "./NotificationOrchestrator";

const { on, warn } = vi.hoisted(() => ({ on: vi.fn(), warn: vi.fn() }));

vi.mock("@backend-infrastructure", () => ({
    eventEmitter: { on },
    log: { warn },
}));

function setup() {
    on.mockReset();
    const sendAndStore = vi.fn().mockResolvedValue(undefined);
    const findByIds = vi.fn().mockResolvedValue([{ id: "m-1", name: "Nike" }]);
    new NotificationOrchestrator(
        { sendAndStore } as never,
        { findByIds } as never,
        {} as never,
        {} as never
    ).registerListeners();
    const handle = on.mock.calls[0]?.[1] as (
        event: NotificationEvent
    ) => Promise<void>;
    return { handle, sendAndStore };
}

describe("NotificationOrchestrator game_won", () => {
    it("tells the winner the prize in their language and opens the wallet", async () => {
        const { handle, sendAndStore } = setup();

        await handle({ type: "game_won", wallet: "0xabc", prizeAmount: 50 });

        expect(sendAndStore).toHaveBeenCalledWith({
            wallets: ["0xabc"],
            type: "game_won",
            payload: {
                en: {
                    title: "You won the Frak Game!",
                    body: "Your €50 prize is on its way to your wallet.",
                    data: { url: expect.stringMatching(/^https:\/\/wallet/) },
                },
                fr: {
                    title: "Tu as gagné le Jeu Frak !",
                    body: expect.stringMatching(
                        /^Tes 50\s€ arrivent dans ton porte-monnaie\.$/
                    ),
                    data: { url: expect.stringMatching(/^https:\/\/wallet/) },
                },
            },
        });
    });

    it("keeps the cents of a prize that has some", async () => {
        const { handle, sendAndStore } = setup();

        await handle({ type: "game_won", wallet: "0xabc", prizeAmount: 12.5 });

        expect(sendAndStore.mock.calls[0]?.[0].payload.en.body).toBe(
            "Your €12.50 prize is on its way to your wallet."
        );
    });

    it("logs a failed send instead of throwing", async () => {
        const { handle, sendAndStore } = setup();
        sendAndStore.mockRejectedValue(new Error("fcm down"));

        await expect(
            handle({ type: "game_won", wallet: "0xabc", prizeAmount: 50 })
        ).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalled();
    });
});

describe("NotificationOrchestrator reward events", () => {
    it("names the merchant who rewarded the wallet", async () => {
        const { handle, sendAndStore } = setup();

        await handle({
            type: "reward_settled",
            notifications: [
                { wallets: ["0xabc"], merchantId: "m-1", rewardCount: 1 },
            ],
        });

        expect(sendAndStore).toHaveBeenCalledWith(
            expect.objectContaining({
                wallets: ["0xabc"],
                type: "reward_settled",
                payload: expect.objectContaining({
                    en: {
                        title: "Reward received!",
                        body: "Your reward from Nike is in your wallet.",
                    },
                }),
            })
        );
    });
});

describe("NotificationOrchestrator announceGameOpened", () => {
    it("broadcasts the prize and the Instagram story, opening the join page", async () => {
        const broadcastAndStore = vi.fn().mockResolvedValue(42);
        const orchestrator = new NotificationOrchestrator(
            { broadcastAndStore } as never,
            {} as never,
            {} as never,
            {} as never
        );

        await expect(orchestrator.announceGameOpened(50)).resolves.toBe(42);

        const joinUrl = expect.stringMatching(
            /^https:\/\/wallet(-dev)?\.frak\.id\/game\/join$/
        );
        expect(broadcastAndStore).toHaveBeenCalledWith({
            type: "game_opened",
            payload: {
                en: {
                    title: "A new Frak Game is live!",
                    body: "Win €50: the code to join is in our Instagram story @frak_fr.",
                    data: { url: joinUrl },
                },
                fr: {
                    title: "Nouveau Jeu Frak !",
                    body: expect.stringMatching(
                        /^Tente de gagner 50\s€ : le code pour participer est en story sur notre Instagram @frak_fr\.$/
                    ),
                    data: { url: joinUrl },
                },
            },
        });
    });
});

describe("NotificationOrchestrator unnamed merchant", () => {
    const sendFor = async (
        type: "reward_pending" | "reward_settled" | "reward_step_unlocked"
    ) => {
        const { handle, sendAndStore } = setup();
        await handle({
            type,
            notifications: [
                { wallets: ["0xabc"], merchantId: "unknown", rewardCount: 1 },
            ],
        });
        return sendAndStore.mock.calls[0]?.[0].payload;
    };

    it("falls back to a store in a pending reward", async () => {
        const payload = await sendFor("reward_pending");

        expect(payload.en.title).toBe("A store rewarded you!");
        expect(payload.fr.title).toBe("Une boutique vous a récompensé !");
    });

    it("falls back to a store in a settled reward", async () => {
        const payload = await sendFor("reward_settled");

        expect(payload.en.body).toBe(
            "Your reward from a store is in your wallet."
        );
        expect(payload.fr.body).toBe(
            "Votre récompense d'une boutique est dans votre porte-monnaie."
        );
    });

    it("falls back to a store in a step unlock", async () => {
        const payload = await sendFor("reward_step_unlocked");

        expect(payload.en.body).toBe("A reward was unlocked at a store.");
        expect(payload.fr.body).toBe(
            "Une récompense a été débloquée chez une boutique."
        );
    });
});

describe("NotificationOrchestrator reward_step_unlocked", () => {
    const send = async (eurAmount?: number) => {
        const { handle, sendAndStore } = setup();
        await handle({
            type: "reward_step_unlocked",
            notifications: [
                {
                    wallets: ["0xabc"],
                    merchantId: "m-1",
                    rewardCount: 1,
                    eurAmount,
                },
            ],
        });
        return sendAndStore.mock.calls[0]?.[0];
    };

    it("says what unlocked, and nothing about the friend", async () => {
        const sent = await send(5);

        expect(sent.type).toBe("reward_step_unlocked");
        expect(sent.payload.en.body).toBe("+€5 unlocked at Nike.");
        expect(sent.payload.fr.body).toMatch(
            /^Vous avez débloqué 5\s€ chez Nike\.$/
        );
    });

    it("still announces an unlock whose token has no price", async () => {
        const sent = await send();

        expect(sent.payload.en.body).toBe("A reward was unlocked at Nike.");
        expect(sent.payload.fr.body).toBe(
            "Une récompense a été débloquée chez Nike."
        );
    });
});
