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
        ["puts the handle in the panel, above the scrolling body", false],
        ["drops the handle with hideHandle", true],
    ])("%s", async (_, hideHandle) => {
        render(
            <Drawer open>
                <DrawerContent hideHandle={hideHandle}>
                    <DrawerTitle>Drawer title</DrawerTitle>
                    <DrawerDescription>Drawer description</DrawerDescription>
                </DrawerContent>
            </Drawer>
        );
        const body = (await screen.findByText("Drawer title")).parentElement;
        const panel = body?.parentElement;
        const handles = panel?.querySelectorAll("[aria-hidden='true']");
        expect(handles).toHaveLength(hideHandle ? 0 : 1);
        if (!hideHandle) {
            expect(panel?.firstElementChild).toBe(handles?.[0]);
            expect(handles?.[0]?.nextElementSibling).toBe(body);
        }
    });
});
