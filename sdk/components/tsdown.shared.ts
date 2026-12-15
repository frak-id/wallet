import { readFileSync } from "node:fs";

export const cdnMinify =
    process.env.STAGE === "production"
        ? { compress: { dropConsole: true } }
        : true;

export const sdkVersion = (
    JSON.parse(
        readFileSync(new URL("./package.json", import.meta.url), "utf8")
    ) as { version: string }
).version;
