/** Every gallery case, keyed `<section id>:<case name>`, and the stories that render that state. */
export const caseMap: Readonly<Record<string, string | readonly string[]>> = {
    // text
    "text:variant display1": "typography-text--display-1",
    "text:variant display": "typography-text--display",
    "text:variant heading1": "typography-text--heading-1",
    "text:variant heading2": "typography-text--heading-2",
    "text:variant heading3": "typography-text--heading-3",
    "text:variant heading4": "typography-text--heading-4",
    "text:variant heading5": "typography-text--heading-5",
    "text:variant heading6": "typography-text--heading-6",
    "text:variant body": "typography-text--body",
    "text:variant bodySmall": "typography-text--body-small",
    "text:variant caption": "typography-text--caption",
    "text:variant label": "typography-text--label",
    "text:variant overline": "typography-text--overline",
    "text:variant tiny": "typography-text--tiny",
    "text:color primary": "typography-text--color-primary",
    "text:color secondary": "typography-text--color-secondary",
    "text:color tertiary": "typography-text--color-tertiary",
    "text:color disabled": "typography-text--color-disabled",
    "text:color action": "typography-text--color-action",
    "text:color error": "typography-text--color-error",
    "text:color success": "typography-text--color-success",
    "text:color warning": "typography-text--color-warning",
    "text:align center in 200px": "typography-text--align-center",
    "text:worst: unbreakable email": "typography-text--long-unbreakable",
    "text:worst: long sentence": "typography-text--long-sentence",
    "text:worst: one character": "typography-text--single-character",
    "text:worst: empty": "typography-text--empty",
    "text:worst: huge number": "typography-text--huge-number",
    "text:worst: non-Latin and emoji": "typography-text--non-latin-and-emoji",
    // stack
    "stack:space xxs": "layout-stack--tight-space",
    "stack:space s": "layout-stack--default",
    "stack:space xl": "layout-stack--loose-space",
    "stack:align left": "layout-stack--align-left",
    "stack:align center": "layout-stack--align-center",
    "stack:align right": "layout-stack--align-right",
    "stack:worst: unbreakable email": "layout-stack--long-unbreakable-text",
    "stack:worst: empty": "layout-stack--empty",
    // box
    "box:bg primary": "layout-box--background-primary",
    "box:bg secondary": "layout-box--default",
    "box:bg elevated": "layout-box--background-elevated",
    "box:bg muted": "layout-box--background-muted",
    "box:bg tertiary": "layout-box--background-tertiary",
    "box:bg disabled": "layout-box--background-disabled",
    "box:bg error": "layout-box--background-error",
    "box:bg success": "layout-box--background-success",
    "box:bg warning": "layout-box--background-warning",
    "box:radius none": "layout-box--radius-none",
    "box:radius xs": "layout-box--radius-extra-small",
    "box:radius m": "layout-box--default",
    "box:radius xl": "layout-box--radius-extra-large",
    "box:radius full": "layout-box--radius-full",
    "box:responsive padding": "layout-box--responsive-padding",
    "box:worst: unbreakable email": "layout-box--long-unbreakable-text",
    "box:worst: empty": "layout-box--empty",
    // inline
    "inline:align left": "layout-inline--align-left",
    "inline:align center": "layout-inline--align-center",
    "inline:align right": "layout-inline--align-right",
    "inline:align space-between": "layout-inline--align-space-between",
    "inline:wraps": "layout-inline--wraps",
    "inline:fill": "layout-inline--fill",
    "inline:alignY baseline": "layout-inline--baseline-aligned",
    "inline:worst: unbreakable email": "layout-inline--long-unbreakable-text",
    "inline:worst: empty": "layout-inline--empty",
    // tiles
    "tiles:1 columns": "layout-tiles--one-column",
    "tiles:2 columns": "layout-tiles--two-columns",
    "tiles:3 columns": "layout-tiles--three-columns",
    "tiles:4 columns": "layout-tiles--four-columns",
    "tiles:responsive columns": "layout-tiles--responsive-columns",
    "tiles:worst: unbreakable email in 2 columns":
        "layout-tiles--long-unbreakable-text",
    "tiles:worst: empty": "layout-tiles--empty",
    // card
    "card:variant elevated": "layout-card--elevated",
    "card:variant muted": "layout-card--muted",
    "card:variant secondary": "layout-card--secondary",
    "card:radius s": "layout-card--radius-small",
    "card:radius m": "layout-card--radius-medium",
    "card:radius l": "layout-card--radius-large",
    "card:padding none": "layout-card--padding-none",
    "card:padding compact": "layout-card--padding-compact",
    "card:padding default": "layout-card--padding-default",
    "card:header title description": "layout-card--with-header",
    "card:worst: unbreakable email": "layout-card--long-unbreakable-text",
    "card:worst: non-Latin and emoji": "layout-card--non-latin-and-emoji",
    "card:worst: empty": "layout-card--empty",
    // spread
    "spread:horizontal": "layout-spread--horizontal",
    "spread:vertical": "layout-spread--vertical",
    "spread:align top": "layout-spread--align-top",
    "spread:align center": "layout-spread--align-center",
    "spread:align bottom": "layout-spread--align-bottom",
    "spread:worst: unbreakable email": "layout-spread--long-unbreakable-text",
    "spread:worst: long sentence": "layout-spread--long-sentence",
    "spread:worst: one child": "layout-spread--single-child",
    // content-block
    "content-block:align center": "layout-contentblock--align-center",
    "content-block:align left": "layout-contentblock--align-left",
    "content-block:worst: unbreakable email":
        "layout-contentblock--long-unbreakable-text",
    "content-block:worst: max width wider than parent":
        "layout-contentblock--max-width-wider-than-parent",
    // icon-circle
    "icon-circle:neutral sm": "layout-iconcircle--neutral-small",
    "icon-circle:neutral md": "layout-iconcircle--neutral-medium",
    "icon-circle:neutral lg": "layout-iconcircle--neutral-large",
    "icon-circle:action sm": "layout-iconcircle--action-small",
    "icon-circle:action md": "layout-iconcircle--action-medium",
    "icon-circle:action lg": "layout-iconcircle--action-large",
    "icon-circle:worst: oversized icon": "layout-iconcircle--oversized-icon",
    // columns
    "columns:widths 1/2 + 1/2": "layout-columns--halves",
    "columns:widths 1/3 + 2/3": "layout-columns--third-and-two-thirds",
    "columns:widths 1/4 + 3/4": "layout-columns--quarter-and-three-quarters",
    "columns:widths 1/5 + 2/5 + 3/5": "layout-columns--fifths-mixed",
    "columns:widths content + 1/2": "layout-columns--content-and-half",
    "columns:space none": "layout-columns--space-none",
    "columns:space xs": "layout-columns--space-extra-small",
    "columns:space xl": "layout-columns--space-extra-large",
    "columns:alignY top": "layout-columns--align-top",
    "columns:alignY center": "layout-columns--align-center",
    "columns:alignY bottom": "layout-columns--align-bottom",
    "columns:worst: unbreakable email": "layout-columns--long-unbreakable-text",
    "columns:worst: long sentence in two columns":
        "layout-columns--long-sentence-in-two-columns",
    "columns:worst: non-Latin and emoji beside content width":
        "layout-columns--non-latin-beside-content-width",
    // accordion
    "accordion:single collapsible, first open":
        "layout-accordion--single-collapsible",
    "accordion:multiple, two open": "layout-accordion--multiple",
    "accordion:disabled item": "layout-accordion--disabled-item",
    "accordion:worst: unbreakable email":
        "layout-accordion--long-unbreakable-text",
    "accordion:worst: long sentence": "layout-accordion--long-sentence",
    "accordion:worst: one character and non-Latin":
        "layout-accordion--single-character-and-non-latin",
    // button
    "button:variant primary": "controls-button--primary",
    "button:variant secondary": "controls-button--secondary",
    "button:variant ghost": "controls-button--ghost",
    "button:variant destructive": "controls-button--destructive",
    "button:variant filter": "controls-button--filter",
    "button:size small": "controls-button--small",
    "button:size medium": "controls-button--medium",
    "button:size large": "controls-button--large",
    "button:size none": "controls-button--size-none",
    "button:size filter": "controls-button--size-filter",
    "button:disabled primary": "controls-button--disabled",
    "button:disabled secondary": "controls-button--disabled-secondary",
    "button:disabled ghost": "controls-button--disabled-ghost",
    "button:disabled destructive": "controls-button--disabled-destructive",
    "button:disabled filter": "controls-button--disabled-filter",
    "button:loading": "controls-button--loading",
    "button:width full in 200px": "controls-button--full-width",
    "button:font size xl": "controls-button--large-text",
    "button:icons": "controls-button--with-icons",
    "button:as link": "controls-button--as-link",
    "button:as link disabled": "controls-button--as-link-disabled",
    "button:worst: unbreakable email": "controls-button--long-label",
    "button:worst: long sentence": "controls-button--long-sentence",
    "button:worst: one character": "controls-button--single-character",
    "button:worst: huge number": "controls-button--huge-number",
    "button:worst: non-Latin and emoji": "controls-button--non-latin-and-emoji",
    // input
    "input:variant default": "controls-input--default",
    "input:variant bare": "controls-input--bare",
    "input:variant soft": "controls-input--soft",
    "input:error default": "controls-input--invalid",
    "input:error bare": "controls-input--invalid-bare",
    "input:error soft": "controls-input--invalid-soft",
    "input:disabled default": "controls-input--disabled",
    "input:disabled bare": "controls-input--disabled-bare",
    "input:disabled soft": "controls-input--disabled-soft",
    "input:length small": "controls-input--small",
    "input:length medium": "controls-input--medium",
    "input:length big": "controls-input--big",
    "input:bare tone muted": "controls-input--bare-muted",
    "input:label and hint": "controls-input--with-label-and-hint",
    "input:sections": "controls-input--with-sections",
    "input:worst: unbreakable email value": "controls-input--long-value",
    "input:worst: long placeholder": "controls-input--long-placeholder",
    "input:worst: non-Latin and emoji value":
        "controls-input--non-latin-and-emoji-value",
    "input:worst: one-character label, unbreakable hint":
        "controls-input--single-character-label-unbreakable-hint",
    // select
    "select:default": "controls-select--default",
    "select:bare elevated": "controls-select--bare-elevated",
    "select:bare muted": "controls-select--bare-muted",
    "select:length medium": "controls-select--medium-length",
    "select:length big": "controls-select--big-length",
    "select:placeholder": "controls-select--placeholder",
    "select:disabled": "controls-select--disabled",
    "select:worst: unbreakable email selected":
        "controls-select--long-selected-value",
    "select:worst: non-Latin and emoji selected":
        "controls-select--non-latin-and-emoji-selected-value",
    // tabs
    "tabs:segmented": "controls-tabs--segmented",
    "tabs:navigation": "controls-tabs--navigation",
    "tabs:segmented full width in 280px": "controls-tabs--segmented-full-width",
    "tabs:navigation full width in 280px":
        "controls-tabs--navigation-full-width",
    "tabs:panel": "controls-tabs--with-panel",
    "tabs:disabled trigger": "controls-tabs--disabled-trigger",
    "tabs:worst: five long labels": "controls-tabs--long-segmented-labels",
    "tabs:worst: navigation with six labels":
        "controls-tabs--many-navigation-labels",
    // switch
    "switch:off": "controls-switch--off",
    "switch:on": "controls-switch--on",
    "switch:disabled off": "controls-switch--disabled-off",
    "switch:disabled on": "controls-switch--disabled-on",
    // checkbox
    "checkbox:unchecked": "controls-checkbox--unchecked",
    "checkbox:checked": "controls-checkbox--checked",
    "checkbox:indeterminate": "controls-checkbox--indeterminate",
    "checkbox:disabled unchecked": "controls-checkbox--disabled-unchecked",
    "checkbox:disabled checked": "controls-checkbox--disabled-checked",
    "checkbox:size l": "controls-checkbox--large",
    // radio-group
    "radio-group:none selected": "controls-radiogroup--none-selected",
    "radio-group:selected": "controls-radiogroup--selected",
    "radio-group:disabled": "controls-radiogroup--disabled",
    "radio-group:size l": "controls-radiogroup--large",
    "radio-group:worst: unbreakable email":
        "controls-radiogroup--long-unbreakable-text",
    "radio-group:worst: long sentence": "controls-radiogroup--long-sentence",
    "radio-group:worst: one option": "controls-radiogroup--single-option",
    // field-label
    "field-label:label and hint": "controls-fieldlabel--label-and-hint",
    "field-label:label only": "controls-fieldlabel--label-only",
    "field-label:hint only": "controls-fieldlabel--hint-only",
    "field-label:reserve 2 lines": "controls-fieldlabel--reserved-label-lines",
    "field-label:worst: unbreakable email":
        "controls-fieldlabel--long-unbreakable-text",
    "field-label:worst: long sentence": "controls-fieldlabel--long-sentence",
    // field-error
    "field-error:status": "controls-fielderror--status",
    "field-error:alert": "controls-fielderror--alert",
    "field-error:worst: unbreakable email":
        "controls-fielderror--long-unbreakable",
    "field-error:worst: long sentence": "controls-fielderror--long-sentence",
    "field-error:worst: one character": "controls-fielderror--single-character",
    "field-error:worst: non-Latin and emoji":
        "controls-fielderror--non-latin-and-emoji",
    // text-area
    "text-area:length small": "controls-textarea--small",
    "text-area:length medium": "controls-textarea--medium",
    "text-area:length big": "controls-textarea--big",
    "text-area:error": "controls-textarea--invalid",
    "text-area:disabled": "controls-textarea--disabled",
    "text-area:resize none": "controls-textarea--resize-none",
    "text-area:label and hint": "controls-textarea--with-label-and-hint",
    "text-area:worst: unbreakable email value":
        "controls-textarea--long-unbreakable-value",
    "text-area:worst: long value": "controls-textarea--long-value",
    "text-area:worst: long placeholder": "controls-textarea--long-placeholder",
    "text-area:worst: non-Latin and emoji value":
        "controls-textarea--non-latin-and-emoji-value",
    "text-area:worst: one-character label, unbreakable hint":
        "controls-textarea--single-character-label-unbreakable-hint",
    // time-input
    "time-input:variant default": "controls-timeinput--default",
    "time-input:variant bare": "controls-timeinput--bare",
    "time-input:variant soft": "controls-timeinput--soft",
    "time-input:empty": "controls-timeinput--empty",
    "time-input:error": "controls-timeinput--invalid",
    "time-input:disabled": "controls-timeinput--disabled",
    "time-input:label and hint": "controls-timeinput--with-label-and-hint",
    "time-input:worst: long label and unbreakable hint":
        "controls-timeinput--long-label-unbreakable-hint",
    "time-input:worst: one-character label":
        "controls-timeinput--single-character-label",
    "time-input:worst: non-Latin and emoji label":
        "controls-timeinput--non-latin-and-emoji-label",
    // stepper
    "stepper:first step active": "controls-stepper--first-step-active",
    "stepper:middle step, completed steps clickable":
        "controls-stepper--middle-step-active",
    "stepper:all completed": "controls-stepper--all-completed",
    "stepper:read-only": "controls-stepper--read-only",
    "stepper:worst: unbreakable email":
        "controls-stepper--long-unbreakable-text",
    "stepper:worst: long sentence": "controls-stepper--long-sentence",
    "stepper:worst: one character and non-Latin":
        "controls-stepper--single-character-and-non-latin",
    // spinner
    "spinner:size s": "feedback-spinner--small",
    "spinner:size m": "feedback-spinner--medium",
    "spinner:size l": "feedback-spinner--large",
    // notice
    "notice:block info": "feedback-notice--info",
    "notice:block warning": "feedback-notice--warning",
    "notice:block error": "feedback-notice--danger",
    "notice:block success": "feedback-notice--success",
    "notice:block neutral": "feedback-notice--neutral",
    "notice:inline info": "feedback-notice--inline-info",
    "notice:inline warning": "feedback-notice--inline-warning",
    "notice:inline error": "feedback-notice--inline-error",
    "notice:inline success": "feedback-notice--inline-success",
    "notice:inline neutral": "feedback-notice--inline-neutral",
    "notice:no icon": "feedback-notice--without-icon",
    "notice:worst: unbreakable email": "feedback-notice--long-unbreakable",
    "notice:worst: long sentence": "feedback-notice--long-sentence",
    "notice:worst: one character": "feedback-notice--single-character",
    "notice:worst: non-Latin and emoji": "feedback-notice--non-latin-and-emoji",
    "notice:worst: empty": "feedback-notice--empty",
    // skeleton
    "skeleton:text": "feedback-skeleton--text",
    "skeleton:circle": "feedback-skeleton--circle",
    "skeleton:rect": "feedback-skeleton--rect",
    "skeleton:worst: percentage width": "feedback-skeleton--percentage-width",
    "skeleton:worst: no dimensions": "feedback-skeleton--no-dimensions",
    // badge
    "badge:medium success": "feedback-badge--success",
    "badge:medium warning": "feedback-badge--warning",
    "badge:medium error": "feedback-badge--danger",
    "badge:medium info": "feedback-badge--info",
    "badge:medium neutral": "feedback-badge--neutral",
    "badge:medium disabled": "feedback-badge--disabled",
    "badge:small success": "feedback-badge--small-success",
    "badge:small warning": "feedback-badge--small-warning",
    "badge:small error": "feedback-badge--small-error",
    "badge:small info": "feedback-badge--small-info",
    "badge:small neutral": "feedback-badge--small-neutral",
    "badge:small disabled": "feedback-badge--small-disabled",
    "badge:worst: unbreakable email": "feedback-badge--long-unbreakable",
    "badge:worst: long sentence": "feedback-badge--long-sentence",
    "badge:worst: one character": "feedback-badge--single-character",
    "badge:worst: huge number": "feedback-badge--huge-number",
    "badge:worst: non-Latin and emoji": "feedback-badge--non-latin-and-emoji",
    "badge:worst: empty": "feedback-badge--empty",
    // empty-state
    "empty-state:title only": "feedback-emptystate--title-only",
    "empty-state:icon, description and action":
        "feedback-emptystate--with-icon-description-and-action",
    "empty-state:worst: unbreakable email":
        "feedback-emptystate--long-unbreakable",
    "empty-state:worst: long sentence": "feedback-emptystate--long-sentence",
    "empty-state:worst: non-Latin and emoji":
        "feedback-emptystate--non-latin-and-emoji",
    // alert-message
    "alert-message:neutral": "feedback-alertmessage--neutral",
    "alert-message:warning": "feedback-alertmessage--warning",
    "alert-message:danger": "feedback-alertmessage--danger",
    "alert-message:steps, action and dismiss":
        "feedback-alertmessage--with-steps-action-and-dismiss",
    "alert-message:worst: unbreakable email":
        "feedback-alertmessage--long-unbreakable",
    "alert-message:worst: long sentence":
        "feedback-alertmessage--long-sentence",
    "alert-message:worst: non-Latin and emoji":
        "feedback-alertmessage--non-latin-and-emoji",
    // progress-bar
    "progress-bar:tone primary": "feedback-progressbar--primary",
    "progress-bar:tone success": "feedback-progressbar--success",
    "progress-bar:value 0": "feedback-progressbar--empty",
    "progress-bar:value 25": "feedback-progressbar--quarter",
    "progress-bar:value 100": "feedback-progressbar--full",
    "progress-bar:height 12": "feedback-progressbar--thick",
    "progress-bar:worst: negative value clamps to 0":
        "feedback-progressbar--negative-clamps-to-zero",
    "progress-bar:worst: huge value clamps to 100":
        "feedback-progressbar--huge-value-clamps-to-hundred",
    "progress-bar:worst: fractional value rounds":
        "feedback-progressbar--fractional-rounds",
    // numbered-circle
    "numbered-circle:primary sm": "feedback-numberedcircle--primary-small",
    "numbered-circle:primary md": "feedback-numberedcircle--primary-medium",
    "numbered-circle:primary lg": "feedback-numberedcircle--primary-large",
    "numbered-circle:secondary sm": "feedback-numberedcircle--secondary-small",
    "numbered-circle:secondary md": "feedback-numberedcircle--secondary-medium",
    "numbered-circle:secondary lg": "feedback-numberedcircle--secondary-large",
    "numbered-circle:action sm": "feedback-numberedcircle--action-small",
    "numbered-circle:action md": "feedback-numberedcircle--action-medium",
    "numbered-circle:action lg": "feedback-numberedcircle--action-large",
    "numbered-circle:filled sm": "feedback-numberedcircle--filled-small",
    "numbered-circle:filled md": "feedback-numberedcircle--filled-medium",
    "numbered-circle:filled lg": "feedback-numberedcircle--filled-large",
    "numbered-circle:worst: zero": "feedback-numberedcircle--zero",
    "numbered-circle:worst: two digits in the smallest circle":
        "feedback-numberedcircle--two-digits-in-smallest",
    "numbered-circle:worst: huge number":
        "feedback-numberedcircle--huge-number",
    "numbered-circle:worst: negative": "feedback-numberedcircle--negative",
    // avatar
    "avatar:size s": "feedback-avatar--small",
    "avatar:size m": "feedback-avatar--medium",
    "avatar:two words": "feedback-avatar--two-words",
    "avatar:three words": "feedback-avatar--three-words",
    "avatar:one word": "feedback-avatar--one-word",
    "avatar:worst: unbreakable email": "feedback-avatar--email-as-name",
    "avatar:worst: one character": "feedback-avatar--single-character",
    "avatar:worst: huge number": "feedback-avatar--huge-number",
    "avatar:worst: non-Latin and emoji": "feedback-avatar--non-latin-and-emoji",
    "avatar:worst: empty": "feedback-avatar--empty-name",
    "avatar:worst: surrogate pair in a name":
        "feedback-avatar--surrogate-pair-name",
    // delta-indicator
    "delta-indicator:s 12": "feedback-deltaindicator--small-positive",
    "delta-indicator:s -5": "feedback-deltaindicator--small-negative",
    "delta-indicator:s 0": "feedback-deltaindicator--small-zero",
    "delta-indicator:m 12": "feedback-deltaindicator--positive",
    "delta-indicator:m -5": "feedback-deltaindicator--negative",
    "delta-indicator:m 0": "feedback-deltaindicator--zero",
    "delta-indicator:worst: huge number":
        "feedback-deltaindicator--huge-number",
    "delta-indicator:worst: huge negative number":
        "feedback-deltaindicator--huge-negative-number",
    "delta-indicator:worst: fractional": "feedback-deltaindicator--fractional",
    "delta-indicator:worst: negative zero":
        "feedback-deltaindicator--negative-zero",
    // status-banner
    "status-banner:title only": "feedback-statusbanner--title-only",
    "status-banner:description and dismiss":
        "feedback-statusbanner--with-description-and-dismiss",
    "status-banner:alert role, custom icon":
        "feedback-statusbanner--alert-with-custom-icon",
    "status-banner:worst: unbreakable email":
        "feedback-statusbanner--long-unbreakable",
    "status-banner:worst: long sentence":
        "feedback-statusbanner--long-sentence",
    "status-banner:worst: one character":
        "feedback-statusbanner--single-character",
    "status-banner:worst: non-Latin and emoji":
        "feedback-statusbanner--non-latin-and-emoji",
    // banner-stack
    "banner-stack:one banner": "feedback-bannerstack--one-banner",
    "banner-stack:three banners": "feedback-bannerstack--three-banners",
    "banner-stack:worst: unbreakable email":
        "feedback-bannerstack--long-unbreakable",
    "banner-stack:worst: long sentence": "feedback-bannerstack--long-sentence",
    // in-app-banner
    "in-app-banner:default": "feedback-inappbanner--default",
    "in-app-banner:worst: unbreakable email":
        "feedback-inappbanner--long-unbreakable",
    "in-app-banner:worst: long sentence": "feedback-inappbanner--long-sentence",
    "in-app-banner:worst: one character":
        "feedback-inappbanner--single-character",
    "in-app-banner:worst: non-Latin and emoji":
        "feedback-inappbanner--non-latin-and-emoji",
    // toast-surface
    "toast-surface:top center": "overlays-toastsurface--top-center",
    "toast-surface:top offset": "overlays-toastsurface--top-offset",
    "toast-surface:worst: unbreakable email":
        "overlays-toastsurface--long-unbreakable",
    "toast-surface:worst: long sentence":
        "overlays-toastsurface--long-sentence",
    // dialog
    "dialog:default": "overlays-dialog--default",
    "dialog:layer top": "overlays-dialog--top-layer",
    "dialog:worst: unbreakable email": "overlays-dialog--long-unbreakable",
    "dialog:worst: long sentence": "overlays-dialog--long-sentence",
    // drawer
    "drawer:default": "overlays-drawer--default",
    "drawer:surface muted": "overlays-drawer--muted-surface",
    "drawer:edge to edge": "overlays-drawer--edge-to-edge",
    "drawer:worst: unbreakable email": "overlays-drawer--long-unbreakable",
    "drawer:worst: long content": "overlays-drawer--long-content",
    // detail-sheet
    "detail-sheet:hero image": "overlays-detailsheet--hero-image",
    "detail-sheet:hero overlay": "overlays-detailsheet--hero-overlay",
    "detail-sheet:surface background2":
        "overlays-detailsheet--surface-background-2",
    "detail-sheet:worst: unbreakable email":
        "overlays-detailsheet--long-unbreakable-title",
    "detail-sheet:worst: non-Latin and emoji":
        "overlays-detailsheet--non-latin-and-emoji-title",
    // responsive-modal
    "responsive-modal:default": "overlays-responsivemodal--default",
    "responsive-modal:worst: unbreakable email":
        "overlays-responsivemodal--long-unbreakable",
    "responsive-modal:worst: long content":
        "overlays-responsivemodal--long-content",
    // sheet
    "sheet:side right": "overlays-sheet--side-right",
    "sheet:side left": "overlays-sheet--side-left",
    "sheet:side top": "overlays-sheet--side-top",
    "sheet:side bottom": "overlays-sheet--side-bottom",
    "sheet:size wide": "overlays-sheet--size-wide",
    "sheet:worst: unbreakable email": "overlays-sheet--long-unbreakable",
    "sheet:worst: long content": "overlays-sheet--long-content",
    // popover
    "popover:default": "overlays-popover--default",
    "popover:worst: unbreakable email": "overlays-popover--long-unbreakable",
    "popover:worst: long sentence": "overlays-popover--long-sentence",
    // alert-dialog
    "alert-dialog:default": "overlays-alertdialog--default",
    "alert-dialog:worst: unbreakable email":
        "overlays-alertdialog--long-unbreakable",
    "alert-dialog:worst: long sentence": "overlays-alertdialog--long-sentence",
    "alert-dialog:worst: non-Latin and emoji":
        "overlays-alertdialog--non-latin-and-emoji",
    // data-table
    "data-table:default": "data-datatable--default",
    "data-table:clickable rows": "data-datatable--clickable-rows",
    "data-table:sorted by rewards": "data-datatable--sorted-by-rewards",
    "data-table:empty message": "data-datatable--empty",
    "data-table:empty placeholder row":
        "data-datatable--empty-with-placeholder",
    "data-table:worst: long cells": "data-datatable--long-cells",
    "data-table:worst: long cells, fixed layout":
        "data-datatable--long-cells-fixed-layout",
    "data-table:worst: long empty message":
        "data-datatable--long-empty-message",
    // table
    "table:default": "data-table--default",
    "table:hugging columns": "data-table--hugging-columns",
    "table:muted empty row": "data-table--muted-empty-row",
    "table:worst: long cells": "data-table--long-cells",
    "table:worst: long cells, hugging columns":
        "data-table--long-cells-hugging-columns",
    "table:worst: long empty message": "data-table--long-empty-message",
    // stat-card
    "stat-card:default": "data-statcard--default",
    "stat-card:highlighted": "data-statcard--highlighted",
    "stat-card:with icon": "data-statcard--with-icon",
    "stat-card:worst: unbreakable email": "data-statcard--long-unbreakable",
    "stat-card:worst: huge number": "data-statcard--huge-number",
    "stat-card:worst: long sentence": "data-statcard--long-sentence",
    "stat-card:worst: one character": "data-statcard--single-character",
    "stat-card:worst: non-Latin and emoji":
        "data-statcard--non-latin-and-emoji",
    // chart-sharing-pie
    "chart-sharing-pie:platform": "charts-piechart--sharing-by-platform",
    "chart-sharing-pie:device": "charts-piechart--sharing-by-device",
    // chart-projected-area
    "chart-projected-area:actual and forecast":
        "charts-areachart--actual-and-forecast",
    // chart-purchases-bar
    "chart-purchases-bar:with reference line":
        "charts-barchart--with-reference-line",
    // chart-affiliate-bar
    "chart-affiliate-bar:clicks": "charts-barchart--daily-clicks",
    "chart-affiliate-bar:actions": "charts-barchart--daily-actions",
    // chart-funnel
    "chart-funnel:five steps": "charts-funnelchart--five-steps",
    // chart-worst-case
    "chart-worst-case:bar single data point":
        "charts-barchart--single-data-point",
    "chart-worst-case:bar all zeros": "charts-barchart--all-zeros",
    "chart-worst-case:bar very large value":
        "charts-barchart--very-large-value",
    "chart-worst-case:area single data point":
        "charts-areachart--single-data-point",
    "chart-worst-case:area all zeros": "charts-areachart--all-zeros",
    "chart-worst-case:area very large value":
        "charts-areachart--very-large-value",
    "chart-worst-case:pie single slice": "charts-piechart--single-slice",
    "chart-worst-case:pie very large value":
        "charts-piechart--very-large-value",
};
