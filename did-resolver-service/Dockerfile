# Build with a pinned multi-platform Node base; keep npm and Debian build tools
# out of the final image.
FROM node:24-trixie-slim@sha256:83079001d4ca6bf276035aa1c7b819b9542fc87a858a4fdc52ccc014bbf92143 AS builder

WORKDIR /workspace
COPY . .
RUN npm ci --ignore-scripts
RUN npm run build -w @midnightntwrk/midnight-did-resolver-service
RUN npm prune --omit=dev --ignore-scripts \
  && mkdir -p did-resolver-service/node_modules

FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS patched-libc

# Overlay the signed Debian security update on the minimal distroless runtime.
# Carry its package record and checksums so scanners see the installed version.
RUN apt-get update \
  && apt-get install -y --download-only --no-install-recommends libc6=2.41-12+deb13u6 \
  && mkdir -p /patched/var/lib/dpkg/status.d /control \
  && dpkg-deb -x /var/cache/apt/archives/libc6_*.deb /patched \
  && dpkg-deb -e /var/cache/apt/archives/libc6_*.deb /control \
  && dpkg-deb -f /var/cache/apt/archives/libc6_*.deb > /patched/var/lib/dpkg/status.d/libc6 \
  && cp /control/md5sums /patched/var/lib/dpkg/status.d/libc6.md5sums

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6 AS runtime

ENV NODE_ENV=production
ENV RESOLVER_HOST=0.0.0.0
WORKDIR /workspace/did-resolver-service

COPY --from=patched-libc /patched/ /
COPY --from=builder --chown=65532:65532 /workspace/node_modules /workspace/node_modules
COPY --from=builder --chown=65532:65532 /workspace/did-resolver-service/node_modules /workspace/did-resolver-service/node_modules
COPY --from=builder --chown=65532:65532 /workspace/did-resolver-service/package.json /workspace/did-resolver-service/package.json
COPY --from=builder --chown=65532:65532 /workspace/did-resolver-service/dist /workspace/did-resolver-service/dist

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3001/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

USER 65532:65532
CMD ["--experimental-specifier-resolution=node", "dist/index.js"]
