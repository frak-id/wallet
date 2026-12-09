// Where a PR's agent review stands: the run on its head, the verdict, every open finding.
// Usage: bun run review:findings [pr number or branch] [--body]

import { execFileSync } from "node:child_process";
import { gunzipSync } from "node:zlib";

const BOT = "github-actions[bot]";
// The action decodes the last block: an earlier one can be quoted in a finding's text.
const STATE = /<!-- agent-review-state:1:([A-Za-z0-9+/=]+) -->/g;
const PENDING_IMPROVEMENTS = "**Improvements on the way**";

type Finding = {
    id: string;
    severity: string;
    title: string;
    body: string;
    path?: string;
    line?: number;
    category?: string;
};
type State = {
    head: string;
    open: Finding[];
    dismissed: { id: string; title: string }[];
};
type Review = { commit_id: string; body: string };
type ReviewComment = {
    id: number;
    in_reply_to_id: number | null;
    login: string;
    first: string;
};
type Run = {
    databaseId: number;
    status: string;
    conclusion: string;
    headSha: string;
    url: string;
    event: string;
};
type Pr = {
    number: number;
    headRefOid: string;
    headRefName: string;
    baseRefName: string;
    url: string;
    state: string;
    isDraft: boolean;
    author: { login: string; is_bot: boolean };
};

const gh = (...args: string[]) =>
    execFileSync("gh", args, {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
    });
const jsonLines = <T>(text: string): T[] =>
    text
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as T);
const short = (sha: string) => sha.slice(0, 9);

const args = process.argv.slice(2);
const showBody = args.includes("--body");
const target = args.filter((arg) => !arg.startsWith("--"));

const repo = gh(
    "repo",
    "view",
    "--json",
    "nameWithOwner",
    "--jq",
    ".nameWithOwner"
).trim();
const pr = JSON.parse(
    gh(
        "pr",
        "view",
        ...target,
        "--json",
        "number,headRefOid,headRefName,baseRefName,url,state,isDraft,author"
    )
) as Pr;
const reviews = jsonLines<Review>(
    gh(
        "api",
        "--paginate",
        `repos/${repo}/pulls/${pr.number}/reviews`,
        "--jq",
        `.[] | select(.user.login == "${BOT}") | {commit_id, body}`
    )
);
const reviewComments = jsonLines<ReviewComment>(
    gh(
        "api",
        "--paginate",
        `repos/${repo}/pulls/${pr.number}/comments`,
        "--jq",
        '.[] | {id, in_reply_to_id, login: .user.login, first: (.body | split("\n")[0])}'
    )
);
const prComments = jsonLines<{ body: string }>(
    gh(
        "api",
        "--paginate",
        `repos/${repo}/issues/${pr.number}/comments`,
        "--jq",
        `.[] | select(.user.login != "${BOT}") | {body}`
    )
);
const runs = JSON.parse(
    gh(
        "run",
        "list",
        "--workflow",
        "agent-review.yml",
        "--branch",
        pr.headRefName,
        "--limit",
        "10",
        "--json",
        "databaseId,status,conclusion,headSha,url,event"
    )
) as Run[];

function notReviewed(): string | undefined {
    if (pr.author.is_bot) return "A bot's PR is never reviewed.";
    if (pr.headRefName === "dev" && pr.baseRefName === "main") {
        return "The dev → main release PR is never reviewed.";
    }
    if (pr.isDraft) {
        return `A draft is not reviewed: \`gh pr ready ${pr.number}\` starts a review of its head.`;
    }
    return undefined;
}

function printRun() {
    const run = runs.find(
        (r) => r.headSha === pr.headRefOid && r.event === "pull_request"
    );
    if (!run) {
        console.log(
            "No review run on the head yet (a newer push cancels the older run)."
        );
        return;
    }
    const outcome = run.conclusion ? ` (${run.conclusion})` : "";
    console.log(`Review run on the head: ${run.status}${outcome} ${run.url}`);
    if (run.status !== "completed") {
        console.log(
            `Wait for it: gh run watch ${run.databaseId} --exit-status --interval 30`
        );
    }
}

function decode(body: string): State | undefined {
    const encoded = [...body.matchAll(STATE)].at(-1)?.[1];
    if (!encoded) return undefined;
    return JSON.parse(gunzipSync(Buffer.from(encoded, "base64")).toString());
}

const threadOf = new Map<string, number>();
for (const comment of reviewComments) {
    if (comment.login !== BOT || comment.in_reply_to_id) continue;
    const id = comment.first.match(/\bF\d+\b/)?.[0];
    if (id) threadOf.set(id, comment.id);
}
const replied = new Set(
    reviewComments
        .filter((c) => c.in_reply_to_id && c.login !== BOT)
        .map((c) => c.in_reply_to_id)
);

function answerOf(id: string): string {
    const thread = threadOf.get(id);
    if (thread) {
        return `thread ${thread}${replied.has(thread) ? ", already answered" : ""}`;
    }
    const named = prComments.some((c) =>
        new RegExp(`\\b${id}\\b`).test(c.body)
    );
    return `no thread: answer in a PR comment naming ${id}${named ? ", already named in one" : ""}`;
}

function printFinding(finding: Finding) {
    const line = finding.line ? `:${finding.line}` : "";
    const where = finding.path ? ` ${finding.path}${line}` : "";
    const kind = finding.category
        ? `improvement, ${finding.category}`
        : finding.severity;
    console.log(
        `\n- ${finding.id} [${kind}]${where}: ${finding.title}\n  (${answerOf(finding.id)})`
    );
    const body = finding.body.trim()
        ? finding.body
        : "(body cut to fit the state: read the thread or --body)";
    console.log(body.replace(/^/gm, "  "));
}

function printFindings(state: State) {
    console.log(`\nOpen findings: ${state.open.length}`);
    for (const finding of state.open) printFinding(finding);
    if (state.dismissed.length) {
        const list = state.dismissed.map((d) => `${d.id} ${d.title}`);
        console.log(`\nDismissed: ${list.join("; ")}`);
    }
}

console.log(
    `PR #${pr.number} (${pr.state}${pr.isDraft ? ", draft" : ""}) ${pr.url}, head ${short(pr.headRefOid)}`
);
const skipped = notReviewed();
if (skipped) console.log(skipped);
else printRun();

const latest = reviews.at(-1);
if (!latest) {
    console.log("No agent review posted yet.");
    process.exit(0);
}

const state = decode(latest.body);
const reviewed = state?.head ?? latest.commit_id;
const verdict =
    latest.body.split("\n").find((line) => /🛑|✅|LGTM/.test(line)) ?? "";
const ofHead =
    reviewed === pr.headRefOid
        ? "the head"
        : "not the head: a newer review is due";
console.log(
    `Latest review: ${verdict.trim()} (of ${short(reviewed)}, ${ofHead})`
);
if (latest.body.includes(PENDING_IMPROVEMENTS)) {
    console.log(
        "Its improvements are still on the way: rerun once the run completes."
    );
}
if (state) printFindings(state);
else console.log("This review has no state block: read it with --body.");

console.log(
    `\nReply on a thread: gh api repos/${repo}/pulls/${pr.number}/comments/<thread>/replies -f body='...'`
);
console.log(
    `Answer one without a thread: gh pr comment ${pr.number} --body 'F<n>: ...'`
);
if (showBody) {
    console.log(
        `\n--- Latest review body ---\n${latest.body.replace(STATE, "").trim()}`
    );
} else {
    console.log("Improvements and the review's summary: rerun with --body.");
}
