# syntax=docker/dockerfile:1
# RustDesk web client for the free RustDesk server (hbbs/hbbr).
# Built from https://github.com/elzuzu/rustdesk-web-selfhosted at a fixed commit,
# plus the changes in anpassung/.

# The result of this stage is plain HTML/JS/WASM, so it runs once on the build machine's own platform.
FROM --platform=$BUILDPLATFORM alpine:3.24 AS build
ARG RWS_COMMIT=d7e714f44cbb5692a092e0c151e032f4df1e512c
ARG VERSION=dev
RUN apk add --no-cache bash git python3 coreutils tar nodejs
WORKDIR /src
RUN git init -q . \
 && git fetch -q --depth 1 https://github.com/elzuzu/rustdesk-web-selfhosted.git "$RWS_COMMIT" \
 && git checkout -q FETCH_HEAD
COPY anpassung/ /anpassung/
RUN ./scripts/extract-assets.sh \
 && ./scripts/patch-assets.sh \
 && python3 /anpassung/anpassung.py \
 && echo "$VERSION" > VERSION \
 && python3 scripts/build-page.py \
 && ./scripts/build-web.sh \
 && chmod -R u=rwX,go=rX html

FROM nginx:1-alpine AS runtime
RUN apk add --no-cache openssl python3
COPY --from=build /src/html/                       /usr/share/nginx/html/
COPY --from=build /src/web/index.html.template     /opt/rustdesk-web/index.html.template
COPY --from=build /src/nginx.conf.template         /opt/rustdesk-web/nginx.conf.template
COPY --from=build /src/fleet/server.py             /opt/rustdesk-web/rechnerliste.py
COPY --from=build /src/LICENSE                     /usr/share/licenses/rustdesk-web/MIT-rustdesk-web-selfhosted.txt
COPY --chmod=755 entrypoint.sh                     /docker-entrypoint.d/40-rustdesk-web.sh
EXPOSE 80
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/healthz || exit 1
