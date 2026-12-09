# syntax=docker/dockerfile:1-labs
#
# Wallet app — self-contained multi-stage build.
#
# Caching strategy (the in-cluster BuildKit's persistent local cache, no registry cache):
#   - Stage `tooling`        : Bun + Node 24 install. Byte-identical through `sdk-builder`
#                              in every SDK-consuming Dockerfile (wallet, listener, business,
#                              shopify, backend), so BuildKit runs those stages once for all
#                              concurrent builds. Keep them identical, `brotli` included.
#   - Stage `deps`           : Workspace package.jsons + frozen-lockfile install. Cache
#                              mount `id=bun-store` is shared across every image in this
#                              repo, so a touched package.json only redownloads diffs.
#   - Stage `sdk-builder`    : Builds SDK packages. ~30s cold; layer is reused as long as
#                              SDK source is unchanged.
#   - Stage `app-builder`    : App source + Vite build. Invalidated only by app/package
#                              source changes.
#   - Final stage            : nginx:alpine with pre-compressed static assets.
#
# Node 24 is required by tsdown/@vanilla-extract/integration during the SDK build:
# vanilla-extract's `compile()` relies on `vm.Script` + `Module._load` via the `eval`
# package, which Bun's Node compat layer cannot satisfy from a VM sandbox.

ARG BUN_VERSION=1.4.4

FROM oven/bun:${BUN_VERSION} AS tooling
RUN --mount=type=cache,id=apt-cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,id=apt-lib,target=/var/lib/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean \
    && apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl gnupg brotli \
    && curl -fsSL https://deb.nodesource.com/setup_24.x | bash - \
    && apt-get install -y --no-install-recommends nodejs

FROM tooling AS deps
WORKDIR /app
COPY --link package.json bun.lock tsconfig.json ./
# `--parents` (Dockerfile 1.7+) preserves directory structure so every workspace
# package.json lands at its canonical path without 22 separate COPY statements.
COPY --link --parents \
    apps/*/package.json \
    services/*/package.json \
    packages/*/package.json \
    sdk/*/package.json \
    example/*/package.json \
    ./
RUN --mount=type=cache,id=bun-store,target=/root/.bun/install/cache,sharing=locked \
    bun install --frozen-lockfile

FROM deps AS sdk-builder
COPY --link sdk ./sdk
COPY --link packages/rpc ./packages/rpc
COPY --link packages/dev-tooling ./packages/dev-tooling
COPY --link packages/design-system ./packages/design-system
RUN bun run build:sdk

FROM sdk-builder AS app-builder
COPY --link packages ./packages
COPY --link apps/wallet ./apps/wallet

ARG NODE_ENV
ARG STAGE
ARG BACKEND_URL
ARG ERPC_URL
ARG FRAK_WALLET_URL

ENV NODE_ENV=$NODE_ENV \
    STAGE=$STAGE \
    BACKEND_URL=$BACKEND_URL \
    ERPC_URL=$ERPC_URL \
    FRAK_WALLET_URL=$FRAK_WALLET_URL

WORKDIR /app/apps/wallet
RUN --mount=type=secret,id=DRPC_API_KEY \
    --mount=type=secret,id=PIMLICO_API_KEY \
    --mount=type=secret,id=NEXUS_RPC_SECRET \
    --mount=type=secret,id=VAPID_PUBLIC_KEY \
    --mount=type=secret,id=POSTHOG_PERSONAL_API_KEY,required=false \
    --mount=type=secret,id=ANDROID_SHA256_FINGERPRINT \
    export DRPC_API_KEY=$(cat /run/secrets/DRPC_API_KEY) && \
    export PIMLICO_API_KEY=$(cat /run/secrets/PIMLICO_API_KEY) && \
    export NEXUS_RPC_SECRET=$(cat /run/secrets/NEXUS_RPC_SECRET) && \
    export VAPID_PUBLIC_KEY=$(cat /run/secrets/VAPID_PUBLIC_KEY) && \
    export POSTHOG_PERSONAL_API_KEY=$(cat /run/secrets/POSTHOG_PERSONAL_API_KEY 2>/dev/null || true) && \
    export ANDROID_SHA256_FINGERPRINT=$(cat /run/secrets/ANDROID_SHA256_FINGERPRINT) && \
    bun run build

# Parallel gzip + brotli pre-compression — one process per CPU instead of serial -exec.
RUN find dist -type f \
    \( -name '*.js' -o -name '*.css' -o -name '*.html' -o -name '*.json' \
       -o -name '*.svg' -o -name '*.txt' -o -name '*.xml' -o -name '*.ico' \) \
    -print0 \
    | xargs -0 -P "$(nproc)" -n 32 sh -c 'gzip -9 -k "$@" && brotli -q 11 "$@"' _ && \
    echo "Pre-compressed $(find dist \( -name '*.gz' -o -name '*.br' \) | wc -l) files (gzip + brotli)"

FROM nginx:1.31.8-alpine
# The module signature encodes PCRE, so pcre2-dev stays; gzip is dropped so zlib is not needed.
RUN set -eux; \
    apk add --no-cache --virtual .brotli-build build-base pcre2-dev; \
    cd /tmp; \
    wget -qO nginx.tar.gz "https://nginx.org/download/nginx-${NGINX_VERSION}.tar.gz"; \
    wget -qO ngx_brotli.tar.gz https://codeload.github.com/google/ngx_brotli/tar.gz/53e0fb55f250f48fe80c0ddbf6c0f7103cdbaae1; \
    echo "27a4352dae4ba4922f9f013f3f0d02359aceeef2701872efa42849c3ba05457a  ngx_brotli.tar.gz" | sha256sum -c -; \
    mkdir nginx ngx_brotli; \
    tar -xzf nginx.tar.gz -C nginx --strip-components=1; \
    tar -xzf ngx_brotli.tar.gz -C ngx_brotli --strip-components=1; \
    cd nginx; \
    ./configure --with-compat --without-http_gzip_module --add-dynamic-module=../ngx_brotli/static; \
    make modules; \
    cp objs/ngx_http_brotli_static_module.so /usr/lib/nginx/modules/; \
    sed -i '1i load_module modules/ngx_http_brotli_static_module.so;' /etc/nginx/nginx.conf; \
    cd /; rm -rf /tmp/*; \
    apk del --no-cache .brotli-build
COPY --from=app-builder /app/apps/wallet/dist /usr/share/nginx/html
COPY apps/wallet/nginx.conf /etc/nginx/conf.d/default.conf
# `include`d by nginx.conf from every block that declares an
# `add_header` of its own, since that suppresses inheritance of the rest.
COPY apps/wallet/nginx-security-headers.conf /etc/nginx/security-headers.conf
EXPOSE 80
