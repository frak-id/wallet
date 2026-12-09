/** `<overflow|clip|focus|overlay|name|pointer>:<story id>` → reason; the spec fails when an entry stops occurring. */

const UNNAMED_POPOVER =
    "Radix Popover content has role=dialog and PopoverContent gives it no aria-label or aria-labelledby";

const UNBREAKABLE =
    "a string with no break opportunity keeps its flex or grid item at full width; break-word only wraps it once the item is already narrower";

export const knownFindings: Record<string, string> = {
    "overflow:controls-button--huge-number": UNBREAKABLE,
    "overflow:controls-button--long-label": UNBREAKABLE,
    "overflow:controls-fielderror--long-unbreakable": UNBREAKABLE,
    "overflow:controls-fieldlabel--long-unbreakable-text": UNBREAKABLE,
    "overflow:controls-input--single-character-label-unbreakable-hint":
        UNBREAKABLE,
    "overflow:controls-radiogroup--long-unbreakable-text": UNBREAKABLE,
    "overflow:controls-textarea--single-character-label-unbreakable-hint":
        UNBREAKABLE,
    "overflow:controls-timeinput--long-label-unbreakable-hint": UNBREAKABLE,
    "overflow:data-statcard--long-unbreakable": UNBREAKABLE,
    "overflow:feedback-bannerstack--long-unbreakable": UNBREAKABLE,
    "overflow:feedback-emptystate--long-unbreakable": UNBREAKABLE,
    "overflow:feedback-numberedcircle--huge-number":
        "a number wider than the circle spills out of it; the circle has a fixed size and no clipping or ellipsis",
    "overflow:feedback-statusbanner--long-unbreakable": UNBREAKABLE,
    "overflow:layout-accordion--long-unbreakable-text": UNBREAKABLE,
    "overflow:layout-box--long-unbreakable-text": UNBREAKABLE,
    "overflow:layout-inline--long-unbreakable-text": UNBREAKABLE,
    "overflow:layout-spread--long-unbreakable-text": UNBREAKABLE,
    "overflow:layout-stack--long-unbreakable-text": UNBREAKABLE,
    "overflow:overlays-confirmationtooltip--long-unbreakable":
        "the tooltip's text has no break opportunity, so it stays at full width inside its surface; the same defect as the toast surface",
    "overflow:overlays-toastsurface--long-unbreakable": UNBREAKABLE,
    "overflow:typography-text--huge-number": UNBREAKABLE,
    "overflow:typography-text--long-unbreakable": UNBREAKABLE,
    "overlay:overlays-alertdialog--long-unbreakable": UNBREAKABLE,
    "overlay:overlays-drawer--long-unbreakable": UNBREAKABLE,
    "name:overlays-popover--default": UNNAMED_POPOVER,
    "name:overlays-popover--long-unbreakable": UNNAMED_POPOVER,
    "name:overlays-popover--long-sentence": UNNAMED_POPOVER,
};
