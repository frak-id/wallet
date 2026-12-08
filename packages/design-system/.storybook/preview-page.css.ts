import { globalStyle } from "@vanilla-extract/css";

// The wallet shell owns scrolling and centers the app on desktop; Storybook's
// docs pages need a normal scrolling document.
globalStyle("html", { height: "auto" });
globalStyle("body", { overflow: "auto", display: "block", minHeight: "auto" });
