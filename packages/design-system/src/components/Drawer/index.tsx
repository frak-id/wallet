import clsx from "clsx";
import type { ComponentProps, ComponentPropsWithRef } from "react";
import { Drawer as DrawerPrimitive } from "vaul";
import {
    drawerBodyEdgeStyle,
    drawerBodyStyle,
    drawerContentEdgeStyle,
    drawerContentMutedStyle,
    drawerContentStyle,
    drawerContentWrapperEdgeStyle,
    drawerContentWrapperStyle,
    drawerFooterStyle,
    drawerHandleStyle,
    drawerHeaderStyle,
    drawerOverlayStyle,
} from "./drawer.css";

/** Bottom drawer root (vaul); compose with `DrawerTrigger`, `DrawerContent`, `DrawerHeader` and `DrawerFooter`. */
export function Drawer({
    shouldScaleBackground = true,
    ...props
}: ComponentProps<typeof DrawerPrimitive.Root> & {
    /** `DrawerContent` always focuses its panel on open, so vaul's option has no effect. */
    autoFocus?: never;
}) {
    return (
        <DrawerPrimitive.Root
            shouldScaleBackground={shouldScaleBackground}
            {...props}
        />
    );
}

export const DrawerTrigger = DrawerPrimitive.Trigger;

export function DrawerOverlay({
    ref,
    className,
    ...props
}: ComponentPropsWithRef<typeof DrawerPrimitive.Overlay>) {
    return (
        <DrawerPrimitive.Overlay
            ref={ref}
            className={clsx(drawerOverlayStyle, className)}
            {...props}
        />
    );
}

export function DrawerContent({
    ref,
    className,
    contentClassName,
    children,
    hideHandle,
    edgeToEdge,
    surface = "default",
    onOpenAutoFocus,
    ...props
}: ComponentPropsWithRef<typeof DrawerPrimitive.Content> & {
    /** Drops the drag handle at the top of the panel. */
    hideHandle?: boolean;
    contentClassName?: string;
    /** Drops the side + bottom margins so the sheet sits flush against the screen edges. */
    edgeToEdge?: boolean;
    /** `muted` swaps the elevated white content bg for a grey surface. */
    surface?: "default" | "muted";
}) {
    const contentClass = clsx(
        drawerContentStyle,
        edgeToEdge && drawerContentEdgeStyle,
        surface === "muted" && drawerContentMutedStyle,
        contentClassName
    );
    return (
        <DrawerPrimitive.Portal>
            <DrawerOverlay />
            <DrawerPrimitive.Content
                ref={ref}
                className={clsx(
                    drawerContentWrapperStyle,
                    edgeToEdge && drawerContentWrapperEdgeStyle,
                    className
                )}
                // vaul cancels Radix's focus-on-open; take focus on the panel
                // itself so Tab starts inside without raising a phone keyboard.
                onOpenAutoFocus={(event) => {
                    onOpenAutoFocus?.(event);
                    if (event.defaultPrevented) return;
                    event.preventDefault();
                    if (event.currentTarget instanceof HTMLElement)
                        event.currentTarget.focus({ preventScroll: true });
                }}
                {...props}
            >
                <div className={contentClass}>
                    {!hideHandle && (
                        <span
                            className={drawerHandleStyle}
                            aria-hidden="true"
                        />
                    )}
                    <div
                        className={clsx(
                            drawerBodyStyle,
                            edgeToEdge && drawerBodyEdgeStyle
                        )}
                    >
                        {children}
                    </div>
                </div>
            </DrawerPrimitive.Content>
        </DrawerPrimitive.Portal>
    );
}

export const DrawerTitle = DrawerPrimitive.Title;

export const DrawerDescription = DrawerPrimitive.Description;

export function DrawerHeader({ className, ...props }: ComponentProps<"div">) {
    return <div className={clsx(drawerHeaderStyle, className)} {...props} />;
}

export function DrawerFooter({ className, ...props }: ComponentProps<"div">) {
    return <div className={clsx(drawerFooterStyle, className)} {...props} />;
}
