#!/usr/bin/env bash
# <outfile> must sit under apps/wallet, the only place node resolves the external @playwright/test; entry.ts is written beside it.
set -euo pipefail

OUTFILE=${1:?usage: bundle-auth.sh <outfile>}
SCRIPT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
WALLET=$(cd "$SCRIPT_DIR/../../../../apps/wallet" && pwd)
ENTRY="$(dirname "$OUTFILE")/entry.ts"

cat >"$ENTRY" <<EOF
export { MockedWebAuthNHelper } from "$WALLET/tests/helpers/mockedWebauthn.helper.ts";
export { AuthPage } from "$WALLET/tests/pages/auth.page.ts";
EOF
cd "$WALLET" && bun build "$ENTRY" --target node --format esm --external @playwright/test --outfile "$OUTFILE"
