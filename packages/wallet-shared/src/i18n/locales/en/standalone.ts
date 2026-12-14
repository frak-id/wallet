// English twin of `../fr/standalone.ts`, lazy-loaded by the standalone
// entrypoints once the language detector settles on `en`.

import { sharing } from "./common.json";
import { sdk } from "./customized.json";
import { installCode } from "./translation.json";

export const translation = { installCode };
export const common = { sharing };
export const customized = { sdk };
