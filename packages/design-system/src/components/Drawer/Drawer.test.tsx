import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerTitle,
    DrawerTrigger,
} from "./index";

describe("Drawer", () => {
    it("should render the trigger", () => {
        render(
            <Drawer>
                <DrawerTrigger>Open drawer</DrawerTrigger>
            </Drawer>
        );
        expect(screen.getByText("Open drawer")).toBeInTheDocument();
    });

    it("rejects vaul's autoFocus, which DrawerContent overrides", () => {
        render(
            // @ts-expect-error autoFocus would be silently ignored
            <Drawer autoFocus>
                <DrawerTrigger>Open drawer</DrawerTrigger>
            </Drawer>
        );
        expect(screen.getByText("Open drawer")).toBeInTheDocument();
    });

    it("should render content, title and description when controlled open", async () => {
        render(
            <Drawer open>
                <DrawerContent hideHandle>
                    <DrawerTitle>Drawer title</DrawerTitle>
                    <DrawerDescription>Drawer description</DrawerDescription>
                    <p>Body content</p>
                </DrawerContent>
            </Drawer>
        );
        expect(await screen.findByText("Drawer title")).toBeInTheDocument();
        expect(screen.getByText("Drawer description")).toBeInTheDocument();
        expect(screen.getByText("Body content")).toBeInTheDocument();
    });

    it.each([
        ["draws the handle inside the panel, above the content", false, 1],
        ["drops the handle with hideHandle", true, 0],
    ])("%s", async (_, hideHandle, handles) => {
        render(
            <Drawer open>
                <DrawerContent hideHandle={hideHandle}>
                    <DrawerTitle>Drawer title</DrawerTitle>
                    <DrawerDescription>Drawer description</DrawerDescription>
                </DrawerContent>
            </Drawer>
        );
        const panel = (await screen.findByText("Drawer title")).parentElement;
        const decorative = panel?.querySelectorAll(
            ":scope > [aria-hidden='true']"
        );
        expect(decorative).toHaveLength(handles);
        if (handles) expect(panel?.firstElementChild).toBe(decorative?.[0]);
    });
});
