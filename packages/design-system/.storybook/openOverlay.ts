import { userEvent, within } from "storybook/test";

/** Opens the story's overlay by pressing its only trigger, so docs pages stay uncovered. */
export async function openOverlay({
    canvasElement,
}: {
    canvasElement: HTMLElement;
}) {
    await userEvent.click(within(canvasElement).getByRole("button"));
}
