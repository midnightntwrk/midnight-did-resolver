# Ledger9 migration (DID 1.0.0-rc4)

This coordinated resolver/manager/secret-storage upgrade consumes the five public
`@midnightntwrk/midnight-did{,-api,-contract,-domain,-jubjub-schnorr}` packages at
**1.0.0-rc4**, including the canonical contract package. Use these exact versions rather
than an npm dist-tag.
Owning source: `midnightntwrk/midnight-did` commit
`4fb86d6305c38845c22b9cc1e2eff4c8bb011d9a`, release `v1.0.0-rc4`.

## Exact runtime profile

| Component | Selected identity |
| --- | --- |
| DID packages/artifacts | 1.0.0-rc4, public npm/GitHub release |
| Compact generated compiler | 0.36.0, compiler commit b5d9e4dfc532fe47011c4f6296e254f4853eb469 |
| Compact language / runtime | 0.28.0 / @midnight-ntwrk/compact-runtime 0.21.0 |
| Runtime state backend | @midnightntwrk/onchain-runtime-v4 4.0.2 (lockfile); distinct from compiler identity |
| Compact JS / Midnight JS | 3.0.2 / `@midnightntwrk` 5.0.3 |
| Ledger | @midnightntwrk/ledger-v9 1.0.2 |
| Wallet facade / DUST | 5.0.1 / 5.1.0 |
| Wallet HD / shielded / unshielded / address-format | 4.0.0 / 4.0.1 / 4.0.1 / 4.0.1 |
| Wallet abstractions / capabilities | 3.0.0 / 4.0.1 |
| Local Node / npm tested during RC4 intake | 24.14.0 / 11.9.0; frozen `npm ci` |
| Standalone node / indexer / proof | 2.1.101 / 4.4.101 / 9.0.1 (local undeployed live flows validated) |
| Disposable topology tooling | testcontainers 11.14.0 (SDK5 node-client optional peer requires ^11.12.0) |
| Published ZKIR | 3.1; generated artifacts consumed, no local compiler invocation |

Direct Midnight JS 5.0.3 and wallet HD/address-format dependencies use the
published `@midnightntwrk` scope, matching the DID API's SDK cohort. The DID
API imports `@midnightntwrk/midnight-did-contract` directly, so the former
`@midnight-ntwrk/contract` root alias is unnecessary. The pinned
`@midnight-ntwrk/compact-runtime@0.21.0` remains because this cohort has no
compatible new-scope replacement for that runtime.

The SDK/Compact JS graph intentionally retains internal Ledger8/onchain-runtime-v3
packages. They do **not** establish public Ledger8 operating support. Decode SDK5
`read.contractState` with the **owning Compact runtime's** Ledger9 decoder, not a
Ledger/WASM instance from a different package. The SDK5 network-id singleton is
removed; use captured wallet/provider network identity.

Public ZK archive SHA-256:
`639a0de0d2bfc0e3df73c5bd590f66aa9fd295ab6b94bd696f81cc80b188303a`.
The matching OCI bundle is
`ghcr.io/midnightntwrk/midnight-did-zk-artifacts:1.0.0-rc4`
(`sha256:d975ee9585588e64cab54441cab49812d0b94e57c8be77aae9888cd8aa7c0d5b`);
its archive and manifest layers match the release assets by SHA-256.
`npm run smoke:did-zk-release-artifacts` independently validates package and archive
payloads through SDK5 Node and Fetch providers with compiler integrity manifests;
it does not mutate installed contract artifacts or compile a contract.

## Ledger9-only replacement deployment

Old Ledger8 contracts are unsupported. Deploy a **replacement** with this cohort;
the new contract address is a **new DID**. On-chain history is not automatically
preserved. No dual-era service support, transparent old-DID continuity, CMA or
verifier-key migration is provided. Do not relabel old serialized state or snapshots.

The resolver remains read-only and indexer-backed. A public resolution request
requires neither a wallet/funding, node/proof service nor a local Compact compiler.
Indexer endpoints remain startup configuration, never caller-selected routing.
Wallet/node/proof infrastructure belongs to manager mutations and live test fixtures.

## Local transport configuration

Both indexer node clients (`NODE` and `SPO_NODE`) honor the startup-only
`LOCAL_NODE_WS_SCHEME` knob. Its default remains **plaintext `ws`**, intended
only for the isolated disposable development network. Setting it to `wss`
requires an actual TLS-capable node endpoint; interpolation neither enables TLS
on the bundled dev node nor proves encrypted deployment. `npm run check:demo`
regression-checks both clients' default and override rendering in all four local
topologies. No scanner policy or alert-state suppression is part of this change.

## Local state and custody

Wallet snapshots are version 3 / `ledger9-sdk5`, and include the opaque SDK
transaction lifecycle bytes as well as shielded/unshielded/DUST/history state.
A missing lifecycle or incompatible snapshot is moved intact to
`backup/wallet-state/<network>/<profile>/<seedHash>-incompatible-<unique id>` before
fresh sync can overwrite its location. Backup failure must stop restoration.
Seed/session/key-store files are not erased or rewritten by cache invalidation.
The seed remains in-memory only: process restart requires explicitly re-supplying
it. Standalone preserves its existing fresh-resync policy (no persisted wallet
cache), avoiding stale state after a disposable chain reset; public-network
profiles use the guarded snapshot restore/quarantine policy.
Backups contain sensitive wallet data and must retain the same local custody controls.

Private state uses a new `midnight-level-db-ledger9/<seedHash>` namespace. Existing
`midnight-level-db` is left untouched for operator backup; it is not reused for a
replacement contract. Existing secret-store deterministic derivation and canonical
fixed-width big-endian Jubjub encodings/signatures remain unchanged. HD4 renamed
its Metadata enum; secret storage explicitly freezes its pre-upgrade numeric
metadata path `m/44'/2400'/account'/4/index`. Nine independently compared baseline
HD3/DID0.7-to-HD4/rc1 vectors and fixed native point/signature bytes protect it. The earlier
0.7.0 JWK-cache invalidation requirement still applies when upgrading from <=0.6.0.

Manager DUST bootstrap uses the API's explicit indexed-block-time readiness
adapter with a bounded deadline, not wall-clock balance. Positive DUST readiness
is not a promise that an arbitrary transaction is affordable.

## Validation status

Local validation includes a frozen install/full installed graph, strict
light/service pipelines, unit/coverage/docs and actual public release-artifact
smoke. The disposable Ledger9 resolver flow tests real wallet lifecycle snapshot
restoration and DID deploy/update/resolve/deactivate through REST. Manager
Chromium E2E covers all three signing curves, indexer-only verification, restart
with explicit seed entry, fresh resync/explicit join/post-restart mutation and
deactivation. Exact-head results and any later CI gaps are recorded on the
intake PR; none of these claims are inferred from upstream DID tests.
For RC4, the artifact smoke matched all 12 published circuits against the
installed contract package. Five resolver Docker integration tests and three
manager browser E2E tests passed on isolated local Ledger9 stacks, along with
40 secret-storage tests and the docs build.
Public preprod/mainnet combinations remain unverified. See the upgrade draft PR
for exact-head commands, evidence and final limitations. No production deployment,
release or package publication is performed by this migration.

`npm audit` reports one high-severity issue in development-only Vite; the
migration does not disable audit checks or claim that advisory is resolved.
`npm audit --omit=dev --audit-level=high` passes with no high or critical
production findings. A narrowly scoped `dockerode@4.0.12` child override pins
`uuid@11.1.1`: SDK5's optional
Testcontainers11 peer otherwise introduces vulnerable UUID10. Dockerode uses
only zero-argument CJS `v4`; that actual call site and real topology are tested.
This is an explicit compatibility exception, not an advisory waiver. Full audit
debt remains tracked separately; do not interpret a passing threshold as an
entirely clean audit.

GitHub code-scanning alerts
[#72](https://github.com/midnightntwrk/midnight-did-resolver/security/code-scanning/72)
and [#73](https://github.com/midnightntwrk/midnight-did-resolver/security/code-scanning/73)
remain open against the published `main` lockfile's `brace-expansion@5.0.9`.
The current `develop` lockfile and this RC4 intake select `5.1.0`, `2.1.8`,
and `1.1.22` at their respective paths; none is the alerted `5.0.9`.
The alerts require promotion/rescan of the actual `main` source before closure.
This is separate from the development-only Vite audit finding above.
