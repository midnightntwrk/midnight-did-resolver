# Build with a pinned multi-platform Node base; keep npm and Debian build tools
# out of the final image.
FROM node:24-trixie-slim@sha256:83079001d4ca6bf276035aa1c7b819b9542fc87a858a4fdc52ccc014bbf92143 AS builder

WORKDIR /workspace
COPY . .
RUN npm ci --ignore-scripts
RUN npm run build -w @midnightntwrk/midnight-did-manager-service
RUN npm prune --omit=dev --ignore-scripts \
  && mkdir -p did-manager-service/node_modules secret-storage/node_modules

FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS runtime

# The pinned Debian base contains libc6 u5; u6 fixes the two remaining high
# glibc findings. Pin the packages so a future rebuild cannot silently drift.
RUN apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    libc6=2.41-12+deb13u6 libc-bin=2.41-12+deb13u6 ca-certificates=20250419+deb13u1 \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /home/nonroot \
  && chown 65532:65532 /home/nonroot \
  && printf 'nonroot:x:65532:65532:nonroot:/home/nonroot:/usr/sbin/nologin\n' >> /etc/passwd \
  && printf 'nonroot:x:65532:\n' >> /etc/group

ENV NODE_ENV=production
# The unauthenticated demo manager must be bound to host loopback by Compose.
ENV DID_MANAGER_HOST=0.0.0.0
ENV HOME=/home/nonroot
WORKDIR /workspace/did-manager-service

COPY --from=builder /usr/local/bin/node /usr/local/bin/node
COPY --from=builder --chown=65532:65532 /workspace/node_modules /workspace/node_modules
COPY --from=builder --chown=65532:65532 /workspace/did-manager-service/node_modules /workspace/did-manager-service/node_modules
COPY --from=builder --chown=65532:65532 /workspace/did-manager-service/package.json /workspace/did-manager-service/package.json
COPY --from=builder --chown=65532:65532 /workspace/did-manager-service/dist /workspace/did-manager-service/dist
COPY --from=builder --chown=65532:65532 /workspace/secret-storage/node_modules /workspace/secret-storage/node_modules
COPY --from=builder --chown=65532:65532 /workspace/secret-storage/package.json /workspace/secret-storage/package.json
COPY --from=builder --chown=65532:65532 /workspace/secret-storage/dist /workspace/secret-storage/dist

EXPOSE 3010

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["/usr/local/bin/node", "-e", "fetch('http://127.0.0.1:3010/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

USER 65532:65532
ENTRYPOINT ["/usr/local/bin/node"]
CMD ["--experimental-specifier-resolution=node", "dist/index.js"]
