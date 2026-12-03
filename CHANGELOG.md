# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

These are the proposed 1.0.0 source notes. npm and Docker publication require
separate approval after reviewed promotion to `main`.

### Added

- Prepare the first public `@midnightntwrk` 1.0.0 resolver, manager, and
  secret-storage npm packages with manual, main-only, provenance-enabled
  publication gates. The manager pins secret storage at the same exact version.
- Validate the published DID 1.0.0 ZK bundle against all 12 installed circuits
  through Node and Fetch configuration providers.

### Changed

- Consume the five published Midnight DID 1.0.0 packages at exact versions,
  canonical `@midnightntwrk` Midnight JS 5.0.3, Ledger 9 1.0.2, and Compact
  runtime 0.21.0. Resolve the legacy contract alias to its canonical package.
- Use the Ledger 9 node, indexer v4, and proof-server cohort for resolver and
  manager operations, with isolated Docker/browser integration coverage.
- Permit an explicitly configured local HTTPS manager origin while keeping the
  default local control-plane boundary.

### Migration

- **Ledger 9 only:** Ledger 8 DIDs require replacement deployment, changing the
  address and DID without automatic on-chain history continuity. No dual-era or
  CMA migration is provided; see `docs/ledger9-migration.md` before upgrading.
- Quarantine incompatible wallet caches before resynchronization and preserve
  encrypted seeds and key references when legacy Jubjub metadata is reprojected.
  A failed key migration must leave the existing secret store accessible.

### Security

- Preserve the patched runtime `brace-expansion` and other audited dependency
  overrides while keeping production audit at zero high or critical findings.
- Use Vite 6.4.6 only under VitePress 1.6.4 to remove the development-only Vite
  high; validate that intentional dependency-metadata edge explicitly in CI.

## [0.1.0-rc.3] - 2026-09-29

### Added

- Add a runnable Docker Compose demo for the resolver and manager release-candidate images.

### Changed

- Upgrade the complete public `@midnight-ntwrk/midnight-did` package family and
  release-artifact smoke test from the previous package line to `0.7.0`.
- Project native ledger Jubjub JWK coordinates using the canonical fixed-width
  big-endian encoding provided by Midnight DID 0.7.0.

### Migration

- Invalidate DID Document snapshots and caches created by Midnight DID 0.6.0
  or earlier, re-resolve ledger-backed DIDs, and rebuild JWK thumbprints and
  JWK-derived identifiers before serving upgraded resolver traffic.
- Automatically re-project persisted file-store Jubjub public JWKs from their
  encrypted private seeds on first open, preserving existing key references
  while replacing legacy little-endian coordinates with canonical 0.7 values.

### Fixed

- Rebalance manager DID transactions whose dust fee transaction draws the same
  random intent segment id, releasing the dust reserved by the failed merge
  instead of failing the operation.
- Stop pull-request scans from `develop` cancelling the `develop` push scan.

### Security

- Remove the unused `circomlibjs` runtime dependency and its vulnerable
  `elliptic` dependency chain.
- Pin patched `fast-uri` and `js-yaml` releases and update Fastify to its
  patched 5.12 release line for release-gate audit compatibility.

## [0.1.0-rc.2] - 2026-08-10

### Added

- Add package coverage thresholds, a pull-request coverage regression gate, and
  retained coverage reports.
- Add deterministic resolver Docker integration and manager Playwright E2E smoke
  coverage, including manager restart and persistence verification.

### Changed

- Update compatible wallet runtime packages and release-candidate demo defaults.

## [0.1.0] - 2026-08-07

### Added

- Publish multi-platform resolver and manager Docker images to GHCR with
  exact-version `0.1.0` tags and stable `latest` tags.
- Add a runnable Docker Compose demo with persistent manager state and local
  Midnight node, indexer, and proof-server dependencies.
- Add release documentation for the stable Docker image handoff.

## [0.1.0-rc.1] - 2026-08-05

### Added

- Add TypeScript DID resolver and manager applications with health endpoints,
  browser interfaces, and standalone/preprod/mainnet configuration profiles.
- Add reusable encrypted secret storage with supported Midnight key profiles.
- Add multi-platform GHCR publication for resolver and manager container
  images, including provenance and SBOM attestations.
- Add repository-local Pi development-loop integration.

### Changed

- Consume the public `@midnight-ntwrk/midnight-did` `0.5.0` package family
  from npmjs.
- Run services as a non-root container user and keep development dependencies
  out of runtime images.

### Security

- Add public-repository scan, least-permission workflow, dependency audit, and
  CODEOWNERS hardening aligned with `midnight-did`.
