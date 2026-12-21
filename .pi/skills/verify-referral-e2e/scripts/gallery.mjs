import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const runs = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

const caption = (result) => {
    const created = Object.entries(result.created)
        .filter(([, values]) => values.length)
        .map(([kind, values]) => `${kind}: ${values.join(", ")}`);
    return [
        `${result.status.toUpperCase()} · ${result.flow} · ${result.store} · ${result.persona}`,
        ...created,
        result.failure?.split("\n")[0],
    ].filter(Boolean);
};

let html = `<!doctype html><meta charset="utf-8"><title>referral e2e</title>
<style>body{font:14px system-ui;margin:24px;background:#f4f4f5}h2{margin-top:40px}h2.fail{color:#b00020}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:16px}
figure{margin:0;background:#fff;padding:8px;border-radius:8px;box-shadow:0 1px 3px #0002}
img{width:100%;border:1px solid #ddd}figcaption{padding-top:6px;color:#333}
pre{white-space:pre-wrap;background:#fff;padding:8px;border-radius:8px;max-height:240px;overflow:auto;font-size:12px}</style>
<h1>Referral e2e</h1>`;
for (const run of runs) {
    const dir = join(root, run);
    const pngs = readdirSync(dir)
        .filter((f) => f.endsWith(".png"))
        .sort();
    const resultFile = join(dir, "result.json");
    const result = existsSync(resultFile)
        ? JSON.parse(readFileSync(resultFile, "utf8"))
        : null;
    if (!pngs.length || !result) continue;
    html += `<h2 class="${result.status === "pass" ? "" : "fail"}">${esc(run)}</h2>${caption(
        result
    )
        .map((line) => `<div>${esc(line)}</div>`)
        .join("")}`;
    html += `<details><summary>observed</summary><pre>${esc(JSON.stringify(result.observed, null, 2))}</pre></details><div class="grid">`;
    for (const png of pngs) {
        const aria = join(dir, png.replace(/\.png$/, ".aria.yml"));
        html += `<figure><a href="${run}/${png}" target="_blank"><img src="${run}/${png}" loading="lazy"></a><figcaption>${esc(png)}</figcaption>${
            existsSync(aria)
                ? `<details><summary>ARIA</summary><pre>${esc(readFileSync(aria, "utf8"))}</pre></details>`
                : ""
        }</figure>`;
    }
    html += "</div>";
}
writeFileSync(join(root, "index.html"), html);
console.log(join(root, "index.html"));
