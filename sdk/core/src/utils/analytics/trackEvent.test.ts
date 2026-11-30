import {
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "../../../tests/vitest-fixtures";
import type { FrakClient } from "../../types";
import { trackEvent } from "./trackEvent";

describe("trackEvent", () => {
    let mockClient: FrakClient;

    beforeEach(() => {
        mockClient = {
            analytics: {
                capture: vi.fn(),
            },
        } as unknown as FrakClient;
    });

    it("should capture the event and its props through the analytics client", () => {
        const props = {
            placement: "footer",
            click_action: "share-modal",
        } as const;
        trackEvent(mockClient, "share_button_clicked", props);

        expect(mockClient.analytics?.capture).toHaveBeenCalledWith(
            "share_button_clicked",
            props
        );
    });

    it("should not throw when client is undefined", () => {
        expect(() => {
            trackEvent(undefined, "share_button_clicked");
        }).not.toThrow();
    });

    it("should not throw when analytics is undefined", () => {
        expect(() => {
            trackEvent({} as FrakClient, "share_button_clicked");
        }).not.toThrow();
    });
});
