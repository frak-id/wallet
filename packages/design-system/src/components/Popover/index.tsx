import * as RadixPopover from "@radix-ui/react-popover";
import clsx from "clsx";
import {
    type ComponentProps,
    type ComponentPropsWithRef,
    createContext,
    use,
    useId,
} from "react";
import { popoverContentStyle } from "./popover.css";

const TriggerIdContext = createContext<string | undefined>(undefined);

/** Floating panel anchored to a trigger (Radix); compose with `PopoverTrigger` and `PopoverContent`. */
export function Popover(props: ComponentProps<typeof RadixPopover.Root>) {
    return (
        <TriggerIdContext value={useId()}>
            <RadixPopover.Root {...props} />
        </TriggerIdContext>
    );
}

export function PopoverTrigger(
    props: ComponentPropsWithRef<typeof RadixPopover.Trigger>
) {
    return <RadixPopover.Trigger id={use(TriggerIdContext)} {...props} />;
}

export const PopoverAnchor = RadixPopover.Anchor;

export const PopoverPortal = RadixPopover.Portal;

/** Radix renders it as a dialog; it takes its trigger's name unless given `aria-label` or `aria-labelledby`. */
export function PopoverContent({
    className,
    align = "center",
    sideOffset = 4,
    ...props
}: ComponentPropsWithRef<typeof RadixPopover.Content>) {
    const triggerId = use(TriggerIdContext);
    return (
        <RadixPopover.Portal>
            <RadixPopover.Content
                className={clsx(popoverContentStyle, className)}
                align={align}
                sideOffset={sideOffset}
                aria-labelledby={props["aria-label"] ? undefined : triggerId}
                {...props}
            />
        </RadixPopover.Portal>
    );
}
