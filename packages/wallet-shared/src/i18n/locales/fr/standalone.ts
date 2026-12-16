// Locale subset for the standalone `/sharing` + `/install` entrypoints: only the
// trees those pages can render, imported by NAME so the bundler drops the rest
// (needs `json.stringify: false`, see `apps/wallet/vite.standalone.config.ts`).

import { sharing } from "./common.json";
import { sdk } from "./customized.json";
import { installCode } from "./translation.json";

export const translation = { installCode };
export const common = { sharing };
export const customized = { sdk };
