---
name: agent-review
description: Wait for the Atelier agent review of a pull request in this repo and act on its findings, fixing each or answering why not, until the review of the head doesn't block. Use after opening or pushing to a PR, when asked to check, address or answer the agent review, or before saying a PR is ready to merge.
---

# Agent review

`.github/workflows/agent-review.yml` reviews every push to a PR with Atelier's agent-review action: two agents at the
same time, one for issues and one for improvements, posting as `github-actions[bot]`. Drafts, PRs opened by a bot and
the dev → main release PR are not reviewed. The review is a verdict (🛑 *Blocking* with a critical or major finding
open, ✅ *Not blocking* with minor ones only, or LGTM), then findings with ids (`F1`, `F2`…) kept from one review to the
next, then improvements (performance, duplication, conventions). A newer push cancels the run in progress. What the
reviewer is told about this repo, on top of the `AGENTS.md` files, is root `REVIEW.md`.

## 1. Wait for the review of the head

```sh
bun run review:findings            # the PR of the current branch; or: bun run review:findings <number|branch> [--body]
```

It prints the run on the PR's head, the latest verdict and the commit it reviewed, and every finding still open with
its file, its body and its thread. A run takes a few minutes, an hour at worst. While it runs, wait for it, in the
background if the harness can, then run `review:findings` again:

```sh
gh run watch <run id> --exit-status --interval 30
```

- The review is current only once it names the head commit. Don't act on a review of an older commit that a newer
  push may already fix.
- The issues are posted first; the improvements are added to the same review when their agent finishes. While the
  script says they are on the way, work on the issues, and wait for the run to end before answering improvements.
- A draft gets no review: `gh pr ready <number>` once it's worth one.

## 2. Act on every open finding

Check a finding before acting on it: read the code it points at. A finding can be wrong.

- **Fix it** when it holds: the smallest change that addresses it, with a test only when the finding is about
  behaviour nothing else would catch (and check the test fails without the fix). Commit it like any other commit,
  through the quality gate in root `AGENTS.md`.
- **Or answer it**: deferred (and where the follow-up is tracked, usually a Linear issue), intended, or won't fix,
  with the reason in a sentence or two a person can check. The next review dismisses an answered finding without
  weighing the reason, so the reason is for the people reading the PR.
- **Critical and major findings block.** Fix them, or ask the user before answering one as deferred or won't fix.
- **Minor findings and improvements** are the author's call, but answer each one, so the next review doesn't carry it.

Answer on the finding's thread when it has one (critical and major findings do), otherwise in a PR comment naming its
id: `review:findings` prints both commands and flags what is already answered. One answer per finding, short:
`Fixed in <sha>: <what changed>.`, or `Deferred: <why>. <follow-up>.` Answer after pushing the fix, so the sha exists
on the PR.

## 3. Push, then wait again

Each push gets a new review, which rules on every earlier finding (fixed, still open, dismissed) and may raise new
ones. Repeat until the review of the head is not 🛑 *Blocking* and nothing critical or major is open.

## 4. Report

Tell the user the verdict on the head, what was fixed, and what was answered and why. Merging is theirs: never merge
the PR, and never call one ready while its latest review blocks or isn't of its head.
