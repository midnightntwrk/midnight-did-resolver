# Local Development

## Repository Layout

| Path | Responsibility |
| --- | --- |
| `did-resolver-service/` | TypeScript resolver service with REST, Swagger, and browser UI. |
| `did-manager-service/` | TypeScript DID manager backend and single-user UI. |
| `secret-storage/` | Local encrypted key storage, signing, verification, and HD derivation. |
| `docs-site/` | VitePress documentation site for GitHub Pages. |

## Prerequisites

- Node.js 24 and npm 10.
- Docker for standalone integration and browser flows.
- Access to the public npmjs registry.

## Setup

```bash
npm ci
npm run build:did-prereqs
```

The TypeScript workspace consumes the exact public `@midnightntwrk/*@1.0.0` DID npm cohort, the DID API's `@midnightntwrk` Midnight JS 5.0.3 dependencies, Ledger9 1.0.2 and Compact runtime0.21.0. Direct Midnight JS dependencies also use the `@midnightntwrk` 5.0.3 cohort. It does not compile DID contracts. SDK5 state is era-tagged and decoded by the owning Compact runtime. The old network-id singleton is removed in favor of captured wallet/provider identity. See [Ledger9 migration and compatibility](./ledger9-migration) for exact identities, safe cache resync and the replacement-deployment policy.

Standalone defaults use node2.1.101, indexer4.4.101 (`/api/v4/graphql`) and proof-server9.0.1. The browser E2E harness owns unique Compose projects and never removes other standalone containers. On Nix, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=$(command -v chromium)` if the downloaded browser cannot use the host linker.

The root manifest pins `@midnightntwrk/midnight-did-contract` directly to the release version used by the DID API. SDK, indexer provider, ZK config provider, HD wallet and address-format dependencies use their published `@midnightntwrk` scope. Compact runtime remains at `@midnight-ntwrk/compact-runtime@0.21.0` until a compatible new-scope release is available.

## Jubjub JWK migration from DID 0.6 or earlier

Version 0.7.0 changes the DID Document projection of native ledger Jubjub
public-key coordinates from little-endian to canonical, fixed-width 32-byte
unsigned big-endian base64url values. Native ledger points, signatures,
offchain MOD1 bytes, and DID hashes do not change.

When moving from DID 0.6.0 or earlier to the current DID 1.0.0 Ledger 9
replacement deployment, follow the [Ledger 9 migration policy](./ledger9-migration)
and invalidate the old JWK projections:

1. Invalidate cached or persisted DID Document snapshots produced by 0.6.0 or
   earlier.
2. Re-resolve ledger-backed DIDs through the upgraded resolver.
3. Rebuild JWK thumbprints, JWK-derived key identifiers, and dependent caches.
4. Keep offchain MOD1 identifiers unchanged and pass only canonical big-endian
   JWK coordinates to the current domain API.

Do not reinterpret old snapshots in place or add an unmarked endian fallback.
The file-backed secret store performs a narrower, safe migration automatically:
when it opens an existing encrypted store, it recomputes each persisted Jubjub
public JWK from the stored private seed and writes the canonical big-endian
coordinates back without changing the key reference. An unimportable entry is
left unchanged and reported without blocking access to other entries. This
does not migrate external DID Document snapshots or caches; those still require
the invalidation steps above.

## Validation

```bash
./run.sh targets
./run.sh --light --strict
./run.sh secret-storage --strict
./run.sh resolver --light --strict
./run.sh manager --light --strict
./run.sh docs
```

## Manager Secret Policy

The manager has no default passphrase. Enter the secret-store passphrase in the browser when starting a session, including after every restart. Recovery is not implemented in the demo.
