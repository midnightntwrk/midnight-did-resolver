# Build with a pinned multi-platform Node base; keep npm and Debian build tools
# out of the final image.
FROM node:24-trixie-slim@sha256:83079001d4ca6bf276035aa1c7b819b9542fc87a858a4fdc52ccc014bbf92143 AS builder

WORKDIR /workspace
COPY . .
RUN npm ci --ignore-scripts
RUN npm run build -w @midnightntwrk/midnight-did-resolver-service
RUN npm prune --omit=dev --ignore-scripts \
  && mkdir -p did-resolver-service/node_modules

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6 AS runtime

ENV NODE_ENV=production
ENV RESOLVER_HOST=0.0.0.0
WORKDIR /workspace/did-resolver-service

COPY --from=builder --chown=65532:65532 /workspace/node_modules /workspace/node_modules
COPY --from=builder --chown=65532:65532 /workspace/did-resolver-service/node_modules /workspace/did-resolver-service/node_modules
COPY --from=builder --chown=65532:65532 /workspace/did-resolver-service/package.json /workspace/did-resolver-service/package.json
COPY --from=builder --chown=65532:65532 /workspace/did-resolver-service/dist /workspace/did-resolver-service/dist

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3001/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

USER 65532:65532
CMD ["--experimental-specifier-resolution=node", "dist/index.js"]
