import type { Scenario } from "../studio";

const TOUR_STORE_MODULE = "/src/stores/onboardingTourStore.ts";

export const welcomeTour: Scenario = {
    name: "welcome-tour",
    description:
        "A new merchant's first visit: the announcement, then the full welcome tour.",
    showAnnouncement: true,
    async run({
        page,
        t,
        expect,
        pause,
        point,
        click,
        openDashboard,
        readTour,
    }) {
        await openDashboard();
        const announcement = page.getByRole("alertdialog");
        await expect(announcement).toBeVisible();
        await point(640, 450);
        await pause(2800);
        await click(
            announcement.getByRole("button", { name: t("welcomePopup.cta") })
        );
        await expect(announcement).toBeHidden();

        // Demo mode never auto-starts the tour: this is the call the auto-start makes for a real merchant, 500 ms after the announcement.
        await pause(500);
        await page.evaluate(async (path) => {
            const { onboardingTourStore } = await import(
                /* @vite-ignore */ path
            );
            onboardingTourStore.getState().startTour("welcome");
        }, TOUR_STORE_MODULE);
        await readTour();
        await point(700, 500);
        await pause(1200);
    },
};
