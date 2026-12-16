#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SKILL_DIR=$(cd "$SCRIPT_DIR/.." && pwd)
REPO=$(cd "$SCRIPT_DIR/../../../.." && pwd)
WALLET="$REPO/apps/wallet"
# Under the main checkout, not this worktree: the ledger lists dev writes and must outlive any worktree.
MAIN=$(dirname "$(git -C "$REPO" rev-parse --path-format=absolute --git-common-dir)")
EVIDENCE_ROOT="$MAIN/.pi/verify-evidence/referral-e2e"
DEFAULT_STORE=frak-dev-05
PERSONA_DIR="${VERIFY_REFERRAL_PERSONA_DIR:-$HOME/.pi/verify-wallet}"
SCRATCH=""
EVIDENCE=""

usage() {
    cat <<'EOF'
Usage:
  verify-referral.sh doctor
  verify-referral.sh flow <share|checkout|sharing-page|claim-code|wallet-plan>
                     [--store S] [--persona P] [--from <run dir>] [--link URL] [--headed]
  verify-referral.sh gallery

flow     runs one step of the chain in Chromium against the store's real dev Shopify storefront,
         the dev wallet (wallet-dev.frak.id) and the gcp-dev backend. It WRITES to dev: orders,
         reward codes, wallets. Needs FRAK_E2E_STORE_PASSWORD (the storefront password).
         --from reads a previous run's result.json; --link is a /sharing URL (sharing-page).
gallery  writes index.html over every run under .pi/verify-evidence/referral-e2e/.
Each flow run writes a NEW directory there (never reused), with result.json, and appends ledger.jsonl.
EOF
}

die() { echo "verify-referral: $*" >&2; exit 2; }

cleanup() {
    if [ -n "$SCRATCH" ] && [ -d "$SCRATCH" ]; then rm -rf -- "$SCRATCH"; fi
    if [ -n "$EVIDENCE" ] && [ -d "$EVIDENCE" ]; then echo "evidence: $EVIDENCE" >&2; fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM

doctor() {
    local ok=0
    say() { printf '%-5s %s\n' "$1" "$2"; [ "$1" = FAIL ] && ok=1; return 0; }
    command -v node >/dev/null && say ok "node $(node -p process.versions.node)" || say FAIL "node not on PATH"
    command -v bun >/dev/null && say ok "bun $(bun --version)" || say FAIL "bun not on PATH (the passkey helpers are bundled with it)"
    local pw exe
    pw=$(cd "$WALLET" && node -p 'require("@playwright/test/package.json").version' 2>/dev/null || true)
    [ -n "$pw" ] && say ok "@playwright/test $pw" || say FAIL "@playwright/test not installed in apps/wallet (bun install)"
    exe=$(cd "$WALLET" && node -p 'require("@playwright/test").chromium.executablePath()' 2>/dev/null || true)
    [ -n "$exe" ] && [ -e "$exe" ] && say ok "chromium for playwright $pw" \
        || say FAIL "chromium missing: (cd apps/wallet && bunx playwright install chromium)"
    [ -x "$REPO/.pi/skills/verify-wallet/scripts/bundle-auth.sh" ] && say ok "passkey helper bundler (verify-wallet/scripts/bundle-auth.sh)" \
        || say FAIL "verify-wallet/scripts/bundle-auth.sh missing or not executable"
    [ -n "${FRAK_E2E_STORE_PASSWORD:-}" ] && say ok "FRAK_E2E_STORE_PASSWORD set" \
        || say FAIL "FRAK_E2E_STORE_PASSWORD not set (the storefront password)"
    local stores store domain wallet backend code
    stores=$(cd "$SCRIPT_DIR" && node --input-type=module -e 'import { loadStore } from "./lib.mjs"; import { readFileSync } from "node:fs"; for (const k of Object.keys(JSON.parse(readFileSync("../stores.json","utf8")))) { const s = loadStore(k); console.log([k, s.domain, s.wallet, s.backend].join(" ")); }' 2>&1) \
        || { say FAIL "stores.json refused: $stores"; return 1; }
    while read -r store domain wallet backend; do
        say ok "store $store allowed: $domain, wallet $wallet"
        code=$(curl -s -o /dev/null -m 20 -w '%{http_code}' "https://$domain/password" || true)
        [ "$code" = 200 ] && say ok "$domain/password answers 200" || say FAIL "$domain/password answered $code"
        code=$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$wallet/" || true)
        [ "$code" = 200 ] && say ok "$wallet answers 200" || say FAIL "$wallet answered $code"
        code=$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$backend/health" || true)
        [ "$code" = 200 ] && say ok "$backend/health answers 200" || say FAIL "$backend/health answered $code"
        local personas
        personas=$(cd "$SCRIPT_DIR" && node --input-type=module -e 'import { personaNames } from "./lib.mjs"; console.log(personaNames(process.argv[1], process.argv[2]).join(" "))' "$PERSONA_DIR" "$store")
        say info "personas for $store: ${personas:-none yet}"
    done <<<"$stores"
    [ -f "$EVIDENCE_ROOT/ledger.jsonl" ] && say info "ledger: $(wc -l <"$EVIDENCE_ROOT/ledger.jsonl" | tr -d ' ') dev writes so far" || say info "no ledger yet"
    return $ok
}

cmd_flow() {
    local flow=${1:-} store=$DEFAULT_STORE persona="" from="" link="" headed=0
    shift || { usage; exit 2; }
    while [ $# -gt 0 ]; do
        case $1 in
        --store) store=${2:?--store needs a name}; shift ;;
        --persona) persona=${2:?--persona needs a name}; shift ;;
        --from) from=${2:?--from needs a run directory}; shift ;;
        --link) link=${2:?--link needs a URL}; shift ;;
        --headed) headed=1 ;;
        *) die "unknown flow option: $1" ;;
        esac
        shift
    done
    [ -f "$SKILL_DIR/flows/$flow.mjs" ] || die "no flow '$flow' (flows/: $(ls "$SKILL_DIR/flows" | sed 's/\.mjs$//' | tr '\n' ' '))"
    if [ -n "$from" ]; then
        from=$(cd "$from" 2>/dev/null && pwd) || die "--from: no such run directory"
        [ -f "$from/result.json" ] || die "--from: $from has no result.json"
    fi

    local dir="$EVIDENCE_ROOT/$(date -u +%Y%m%dT%H%M%SZ)-$flow"
    [ -e "$dir" ] && die "evidence dir already exists, refusing to reuse it: $dir"
    mkdir -p "$EVIDENCE_ROOT" "$dir"
    [ -f "$MAIN/.pi/verify-evidence/.gitignore" ] || echo '*' >"$MAIN/.pi/verify-evidence/.gitignore"
    EVIDENCE=$dir

    mkdir -p "$PERSONA_DIR" && chmod 700 "$PERSONA_DIR"
    mkdir -p "$WALLET/node_modules/.cache/verify-referral"
    SCRATCH=$(mktemp -d "$WALLET/node_modules/.cache/verify-referral/run.XXXXXX")
    "$REPO/.pi/skills/verify-wallet/scripts/bundle-auth.sh" "$SCRATCH/real-auth.mjs" >"$EVIDENCE/bundle.log" 2>&1 \
        || die "bundling the passkey helpers failed, see $EVIDENCE/bundle.log"

    local rc=0
    REPO_DIR="$REPO" EVIDENCE_DIR="$EVIDENCE" VERIFY_REAL_AUTH="$SCRATCH/real-auth.mjs" PERSONA_DIR="$PERSONA_DIR" FLOW="$flow" STORE="$store" \
        PERSONA="$persona" FROM="$from" LINK="$link" VERIFY_HEADED="$headed" \
        node --no-warnings "$SCRIPT_DIR/run.mjs" || rc=$?
    # exit 2 without a result.json is a refusal before anything ran: leave no evidence directory behind
    if [ "$rc" = 2 ] && [ ! -f "$EVIDENCE/result.json" ]; then rm -rf -- "$EVIDENCE"; EVIDENCE=""; fi
    return $rc
}

case ${1:-} in
doctor) doctor ;;
flow) shift; cmd_flow "$@" ;;
gallery) [ -d "$EVIDENCE_ROOT" ] || die "no runs yet under $EVIDENCE_ROOT"; node "$SCRIPT_DIR/gallery.mjs" "$EVIDENCE_ROOT" ;;
-h | --help | help) usage ;;
*) usage; exit 2 ;;
esac
