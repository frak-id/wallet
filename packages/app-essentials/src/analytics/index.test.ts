import { afterEach, describe, expect, it, vi } from "vitest";
import {
    captureException,
    installGlobalErrorHandlers,
    isGlobalErrorSource,
} from "./index";

function fakeClient() {
    return { capture: vi.fn() };
}

describe("captureException", () => {
    it("captures $exception with the exception list, level and properties", async () => {
        const client = fakeClient();
        await captureException(client, new TypeError("boom"), {
            source: "manual",
        });

        expect(client.capture).toHaveBeenCalledTimes(1);
        const [event, properties] = client.capture.mock.calls[0];
        expect(event).toBe("$exception");
        expect(properties.source).toBe("manual");
        expect(properties.$exception_level).toBe("error");
        expect(properties.$exception_list[0]).toMatchObject({
            type: "TypeError",
            value: "boom",
            mechanism: { handled: true },
        });
        expect(
            properties.$exception_list[0].stacktrace.frames.length
        ).toBeGreaterThan(0);
    });

    it("coerces non-Error values and honours level and handled", async () => {
        const client = fakeClient();
        await captureException(
            client,
            "plain message",
            {},
            {
                level: "warning",
                handled: false,
            }
        );

        const properties = client.capture.mock.calls[0][1];
        expect(properties.$exception_level).toBe("warning");
        expect(properties.$exception_list[0].value).toContain("plain message");
        expect(properties.$exception_list[0].mechanism.handled).toBe(false);
    });

    it("swallows a client that throws", async () => {
        const client = {
            capture: vi.fn(() => {
                throw new Error("transport down");
            }),
        };
        await expect(
            captureException(client, new Error("boom"))
        ).resolves.toBeUndefined();
    });
});

describe("installGlobalErrorHandlers", () => {
    let uninstall: (() => void) | undefined;

    afterEach(() => {
        uninstall?.();
        uninstall = undefined;
    });

    it("reports window errors with their location", () => {
        const capture = vi.fn();
        uninstall = installGlobalErrorHandlers(capture);
        const error = new Error("uncaught");
        window.dispatchEvent(
            new ErrorEvent("error", {
                error,
                filename: "app.js",
                lineno: 3,
                colno: 7,
            })
        );

        expect(capture).toHaveBeenCalledWith(error, "window_error", {
            filename: "app.js",
            lineno: 3,
            colno: 7,
        });
    });

    it("reports unhandled rejections with their reason", () => {
        const capture = vi.fn();
        uninstall = installGlobalErrorHandlers(capture);
        const event = new Event("unhandledrejection");
        Object.assign(event, { reason: "nope" });
        window.dispatchEvent(event);

        expect(capture).toHaveBeenCalledWith("nope", "unhandled_rejection");
    });

    const dispatchError = (message: string, lineno = 1) =>
        window.dispatchEvent(
            new ErrorEvent("error", {
                message,
                error: new Error(message),
                filename: "app.js",
                lineno,
            })
        );

    it.each([
        ["ResizeObserver loop completed with undelivered notifications."],
        ["ResizeObserver loop limit exceeded"],
        ["Script error."],
    ])("ignores %s", (message) => {
        const capture = vi.fn();
        uninstall = installGlobalErrorHandlers(capture);
        dispatchError(message);
        expect(capture).not.toHaveBeenCalled();
    });

    it("reports the same error at the same place once per 10 s", () => {
        vi.useFakeTimers();
        const capture = vi.fn();
        uninstall = installGlobalErrorHandlers(capture);
        dispatchError("boom");
        dispatchError("boom");
        dispatchError("boom", 2);
        expect(capture).toHaveBeenCalledTimes(2);

        vi.advanceTimersByTime(10_000);
        dispatchError("boom");
        expect(capture).toHaveBeenCalledTimes(3);
        vi.useRealTimers();
    });

    const dispatchRejection = (reason: unknown) => {
        const event = new Event("unhandledrejection");
        Object.assign(event, { reason });
        window.dispatchEvent(event);
    };

    it("tells apart rejections that carry no message by their shape", () => {
        const capture = vi.fn();
        uninstall = installGlobalErrorHandlers(capture);
        dispatchRejection({ status: 500, value: { message: "a" } });
        dispatchRejection({ status: 401, value: { message: "b" } });
        dispatchRejection({ status: 500, value: { message: "c" } });
        dispatchRejection(undefined);
        dispatchRejection(new Map());

        expect(capture).toHaveBeenCalledTimes(4);
    });

    it("stops after 20 reports per page load", () => {
        const capture = vi.fn();
        uninstall = installGlobalErrorHandlers(capture);
        for (let i = 0; i < 30; i++) dispatchError(`error ${i}`);
        expect(capture).toHaveBeenCalledTimes(20);
    });

    it("stops reporting once uninstalled", () => {
        const capture = vi.fn();
        installGlobalErrorHandlers(capture)();
        window.dispatchEvent(new Event("unhandledrejection"));

        expect(capture).not.toHaveBeenCalled();
    });
});

describe("isGlobalErrorSource", () => {
    it.each([
        ["window_error", true],
        ["unhandled_rejection", true],
        ["manual", false],
        [undefined, false],
    ])("%s → %s", (source, expected) => {
        expect(isGlobalErrorSource(source)).toBe(expected);
    });
});
