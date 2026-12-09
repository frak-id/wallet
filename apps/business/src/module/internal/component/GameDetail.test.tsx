import type { GameAdmin } from "@frak-labs/backend-elysia/orchestration/schemas";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key: string, options?: { count?: number }) =>
            options?.count === undefined ? key : `${key}:${options.count}`,
        i18n: { language: "en" },
    }),
}));

vi.mock("@tanstack/react-router", () => ({
    Link: ({ children }: { children: React.ReactNode }) => (
        <a href="/">{children}</a>
    ),
}));

const announce: {
    mutate: ReturnType<typeof vi.fn>;
    isPending: boolean;
    error: null;
    data?: { recipients: number };
} = { mutate: vi.fn(), isPending: false, error: null };
vi.mock("../api", () => ({
    useAnnounceGame: () => announce,
}));

import { AnnounceGame } from "./GameDetail";

const HOUR_MS = 60 * 60 * 1000;

function gameOf(overrides: Partial<GameAdmin> = {}): GameAdmin {
    return {
        id: "g",
        status: "active",
        startsAt: new Date(Date.now() - HOUR_MS),
        endsAt: new Date(Date.now() + HOUR_MS),
        announcedAt: null,
        ...overrides,
    } as GameAdmin;
}

describe("AnnounceGame", () => {
    beforeEach(() => {
        announce.data = undefined;
    });

    it("offers the push while the game is live and not announced", () => {
        render(<AnnounceGame game={gameOf()} />);
        expect(
            screen.getByRole("button", {
                name: "internal.game.announce.trigger",
            })
        ).toBeTruthy();
    });

    it.each([
        {
            name: "upcoming",
            game: { startsAt: new Date(Date.now() + HOUR_MS) },
        },
        { name: "paused", game: { status: "paused" as const } },
    ])("hides the push when the game is $name", ({ game }) => {
        const { container } = render(<AnnounceGame game={gameOf(game)} />);
        expect(container.textContent).toBe("");
    });

    it("shows when the push went out instead of the button", () => {
        render(<AnnounceGame game={gameOf({ announcedAt: new Date() })} />);
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.getByText("internal.game.announce.sentAt")).toBeTruthy();
    });

    it("shows how many wallets the push just reached", () => {
        announce.data = { recipients: 42 };
        render(<AnnounceGame game={gameOf()} />);
        expect(
            screen.getByText("internal.game.announce.sentTo:42")
        ).toBeTruthy();
    });
});
