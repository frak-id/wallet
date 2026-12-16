import type { EstimatedReward } from "@frak-labs/core-sdk";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Faq } from "./Faq";
import { noRewardContext, type SharingReward } from "./types";

const t = (key: string, opts?: Record<string, unknown>): string =>
    key === "sdk.sharingPage.faq.reward.referrerLabel"
        ? "Reward as ambassador"
        : key === "sdk.sharingPage.faq.reward.percentOfBasket"
          ? `${opts?.percent}% of basket`
          : key;

const percentage = (percent: number): EstimatedReward => ({
    payoutType: "percentage",
    percent,
    percentOf: "purchase_amount",
});

const readyWithBreakdown: SharingReward = {
    status: "ready",
    breakdown: { referrer: percentage(10), minPurchaseValue: 50 },
};

/** Radix only mounts an accordion panel once it is open. */
function openQuestion(id: string) {
    fireEvent.click(screen.getByText(`sdk.sharingPage.faq.q${id}`));
}

describe("Faq", () => {
    it("renders every question, keyed by a declared id rather than a list index", () => {
        render(<Faq reward={{ status: "loading" }} t={t} />);

        for (const id of ["1", "2", "3", "4", "5", "6"]) {
            expect(
                screen.getByText(`sdk.sharingPage.faq.q${id}`)
            ).toBeInTheDocument();
        }
    });

    it("attaches the reward breakdown to the slot that declares it", async () => {
        render(<Faq reward={readyWithBreakdown} t={t} />);
        openQuestion("6");

        expect(
            await screen.findByText("Reward as ambassador")
        ).toBeInTheDocument();
    });

    it("loads the breakdown only once its question opens", async () => {
        render(<Faq reward={readyWithBreakdown} t={t} />);

        expect(
            screen.queryByText("Reward as ambassador")
        ).not.toBeInTheDocument();
        openQuestion("6");
        expect(screen.getByText("sdk.sharingPage.faq.a6")).toBeInTheDocument();
        expect(
            await screen.findByText("Reward as ambassador")
        ).toBeInTheDocument();
    });

    it("puts it on no other question", async () => {
        render(<Faq reward={readyWithBreakdown} t={t} />);
        openQuestion("6");
        await screen.findByText("Reward as ambassador");
        openQuestion("5");

        expect(screen.getByText("sdk.sharingPage.faq.a5")).toBeInTheDocument();
        expect(
            screen.queryByText("Reward as ambassador")
        ).not.toBeInTheDocument();
    });

    it("keeps the answer when the breakdown fails to load", async () => {
        vi.resetModules();
        vi.doMock("./RewardBreakdown", () => {
            throw new Error("chunk load failed");
        });
        const { Faq: FaqWithoutChunk } = await import("./Faq");
        render(<FaqWithoutChunk reward={readyWithBreakdown} t={t} />);
        openQuestion("6");
        await expect(import("./RewardBreakdown")).rejects.toThrow();
        await act(async () => {});

        expect(screen.getByText("sdk.sharingPage.faq.a6")).toBeInTheDocument();
        expect(
            screen.queryByText("Reward as ambassador")
        ).not.toBeInTheDocument();
        vi.doUnmock("./RewardBreakdown");
    });

    it("renders no breakdown while the reward is still loading", () => {
        render(<Faq reward={{ status: "loading" }} t={t} />);
        openQuestion("6");

        expect(
            screen.queryByText("Reward as ambassador")
        ).not.toBeInTheDocument();
    });

    it("drops the earning and payout questions when the reward is empty", () => {
        render(<Faq reward={{ status: "empty" }} t={t} />);

        for (const id of ["1", "4", "5", "6"]) {
            expect(
                screen.getByText(`sdk.sharingPage.faq.q${id}`)
            ).toBeInTheDocument();
        }
        for (const id of ["2", "3"]) {
            expect(
                screen.queryByText(`sdk.sharingPage.faq.q${id}`)
            ).not.toBeInTheDocument();
        }
    });

    it("renders every question for a ready reward", () => {
        render(<Faq reward={{ status: "ready" }} t={t} />);

        for (const id of ["1", "2", "3", "4", "5", "6"]) {
            expect(
                screen.getByText(`sdk.sharingPage.faq.q${id}`)
            ).toBeInTheDocument();
        }
    });

    it("asks the reward-free calculation question when the reward is empty", () => {
        const spy = vi.fn(t);
        render(<Faq reward={{ status: "empty" }} t={spy} />);

        expect(spy).toHaveBeenCalledWith(
            "sdk.sharingPage.faq.q6",
            noRewardContext
        );
    });

    it("asks the base calculation question when the reward is ready", () => {
        const spy = vi.fn(t);
        render(<Faq reward={{ status: "ready" }} t={spy} />);

        const q6 = spy.mock.calls.find(
            ([key]) => key === "sdk.sharingPage.faq.q6"
        );
        expect(q6?.[1]).toBeUndefined();
    });

    it.each([
        ["a ceiling", { upTo: true }],
        ["a floor", { from: true }],
        ["no figure claim at all", {}],
    ])(
        "asks the plan variant of the answers when the plan has %s",
        (_, figure) => {
            const spy = vi.fn(t);
            render(
                <Faq
                    reward={{
                        status: "ready",
                        ...figure,
                        breakdown: { plan: { steps: [] } },
                    }}
                    t={spy}
                />
            );

            expect(spy).toHaveBeenCalledWith("sdk.sharingPage.faq.a3", {
                context: "plan",
            });
            expect(spy).toHaveBeenCalledWith("sdk.sharingPage.faq.a6", {
                context: "plan",
            });
        }
    );

    it("hands a plan to the breakdown", async () => {
        render(
            <Faq
                reward={{
                    status: "ready",
                    upTo: true,
                    breakdown: {
                        plan: {
                            steps: [
                                { from: 1, to: 3, referrer: percentage(10) },
                            ],
                        },
                    },
                }}
                t={t}
            />
        );
        openQuestion("6");

        expect(
            await screen.findByText("Reward as ambassador")
        ).toBeInTheDocument();
        expect(
            screen.getByText("sdk.sharingPage.faq.reward.plan.percentOfPayment")
        ).toBeInTheDocument();
    });

    it("asks the base calculation question while the reward is loading", () => {
        const spy = vi.fn(t);
        render(<Faq reward={{ status: "loading" }} t={spy} />);

        const q6 = spy.mock.calls.find(
            ([key]) => key === "sdk.sharingPage.faq.q6"
        );
        expect(q6).toBeDefined();
        expect(q6?.[1]).toBeUndefined();
    });
});
