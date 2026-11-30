# Resolver DID 1.0.0-rc3 cascade preflight

This is a preparation checklist, not release approval. The resolver, manager,
and secret-storage packages currently consume the exact public DID
`1.0.0-rc2` cohort. Keep those pins until the new-scope `1.0.0-rc3` npm
payloads, owning release tag, and matching ZK artifacts have been verified.
Never consume the bootstrap `latest` tag or copy DID tarballs into this repo.

As checked on 2026-11-30, none of the five
`@midnightntwrk/midnight-did{,-api,-contract,-domain,-jubjub-schnorr}`
`1.0.0-rc3` versions or the `v1.0.0-rc3` GitHub release was available. Recheck
at handoff; this observation is not a future availability claim.

## Verify the upstream release before changing pins

1. Read the published versions and `dist.integrity`/tarball metadata for all
   five `@midnightntwrk` packages from npmjs. Verify the owning
   `midnightntwrk/midnight-did` tag/release, source commit, release manifest,
   archive/checksum assets, and matching packaged contract ZK files. Record
   immutable package integrities, source SHA, asset digests, and release links.
2. Inspect the published DID API dependency graph for exact Midnight JS,
   Compact runtime, Ledger, wallet, and onchain runtime identities. Do not
   advance SDK 5.0.1 or Ledger 9 1.0.2 solely from bot PRs; reassess those
   versions with the upstream cohort under
   [issue #183](https://github.com/midnightntwrk/midnight-did-resolver/issues/183).
   Preserve single Ledger WASM class identity and the alias used for the API's
   managed DID artifacts.
3. Reject a mixed release or mismatched artifacts. Make no pin change until
   the complete public cohort and its release evidence are available.

## One synchronized consumer change

After upstream verification, update the five exact DID dependencies and
overrides in root `package.json`, plus each direct DID reference in
`secret-storage`, `did-resolver-service`, and `did-manager-service` manifests.
Update the `@midnight-ntwrk/contract` npm alias to the same contract version,
then regenerate `package-lock.json` with the pinned Node/npm toolchain and
verify `npm ci` from a clean install. Align
`scripts/check-did-package-refs.mjs` with the published runtime graph; keep its
single-cohort and legacy-package guards. Do not change package names, copy
generated DID sources, or adopt the DID `latest` dist-tag.

Refresh `scripts/smoke-did-zk-release-artifacts.mjs` with the verified RC3
source commit, archive/checksum asset IDs, digest, and manifest identity. It
must continue to compare the release archive and installed package independently
through Node and Fetch ZK config providers without mutating installed files.
Correct the CI step label that still calls this an "rc1" smoke.

The checked-in workspace/service/secret-storage base version is `1.0.0`.
Docker image RC syntax is `1.0.0-rc.N`, while DID npm RC syntax is
`1.0.0-rc3`; do not infer image candidate numbering from the DID tag. The
planned next image candidate is `1.0.0-rc.1`, subject to the release owner.
This repository has no npm RC publication workflow: its current workspaces
remain private, and the separate stable npm preparation is unmerged.

## Consumer and image evidence

Before a consumer PR, run the repository's gate with the supported target-first
argument order:

```bash
npm ci
npm run check:did-libs
npm ls --all
npm run typecheck:all
npm run smoke:did-zk-release-artifacts
./run.sh --light
./run.sh resolver --strict
./run.sh manager --strict
./run.sh secret-storage --strict
./run.sh docs
```

Retain the exact-head hosted CI, Docs, and Scan results. CI must include
per-package coverage, resolver container and DID lifecycle integration,
manager standalone browser E2E, both application image builds, and the
Docker runtime smoke. Test resolver read-only resolution with the published
contract artifacts and manager deployment, update, resolve, deactivation,
funding readiness, signatures, restart, and profile isolation against the
supported Ledger 9 node/indexer/proof-server cohort. Record the exact runtime
image versions and Git SHA. A local Docker address-pool failure is an
infrastructure blocker, not evidence that the test passed.

For an approved RC image publication from a ref containing the channel-aware
workflow, verify the two exact GHCR tags, multi-architecture index digests,
SBOM/provenance, and Cosign identities. Start both digest-pinned images in the
demo with real dependencies; check health/readiness, DID lifecycle, manager
persistent state across `demo-down`/restart, and rollback behavior. Do not use
the older tag-triggered workflow currently on `main` for this release train.
Do not dispatch image publication as a preflight test.

## Docs and release gates

- Update README, service and secret-storage READMEs, local-development guide,
  Ledger 9 migration guide, changelog, testing strategy, and publishing guide
  for the verified DID RC3 source, package scope, runtime profile, artifacts,
  image candidate, and replacement-DID/state-restore limits. Review the HD
  derivation ADR and secret-storage workspace guide for stale Ledger 8 claims;
  preserve genuinely historical text as history.
- Regenerate mirrored source docs and TypeDoc, build VitePress, and check links.
  PR/develop Docs runs build only; GitHub Pages deploys from `main` after
  promotion.
- Keep the open security and release findings in [#109](https://github.com/midnightntwrk/midnight-did-resolver/issues/109),
  [#137](https://github.com/midnightntwrk/midnight-did-resolver/issues/137),
  [#183](https://github.com/midnightntwrk/midnight-did-resolver/issues/183), and
  [#184](https://github.com/midnightntwrk/midnight-did-resolver/issues/184)
  visible. `main` is behind `develop`, and the default-branch alert inventory
  must be reconciled at promotion. The additive Required CI status
  is green on its preparation branch but is not yet merged or required.
- Preserve signed/DCO commits, code-owner review, current branch protections,
  exact-source release approval, and the two-image security/rollback evidence.
  The channel-aware Docker workflow has no protected release environment;
  stable npm preparation expects an `npm-release` environment that is not yet
  configured. No normal merge or publication is part of this preflight.

## Release evidence to fill before approval

| Evidence | Required receipt |
| --- | --- |
| Upstream DID RC3 | Five exact npm versions and integrities, owning tag and source SHA, ZK archive/checksum asset IDs and digest, package/archive manifest match |
| Resolver consumer | Exact signed candidate SHA and base; frozen install and full compatibility guard; unit, coverage, lifecycle, browser, Docs and Scan run URLs at that SHA |
| Security | Default-branch alert reconciliation and explicit disposition for each remaining release-relevant finding under #109 and #137 |
| RC images | Both exact tags and index digests, amd64/arm64 SBOM/provenance, Cosign verification, digest-pinned demo health and DID lifecycle |
| Persistence | Manager state and profile isolation after `demo-down`/restart, backup/restore behavior, and rollback evidence without deleting custody files |
| Stable npm | Three exact package names, packed tarball hashes, fresh consumer installs/exports, published upstream stable versions, provenance and dist-tag receipts |
| Approval | Code-owner/release review, protected-source SHA, npm/GHCR scope owners and environment reviewers, separate publication approval |

### npm bootstrap and Trusted Publisher owners

The three desired Resolver package names are
`@midnightntwrk/midnight-did-secret-storage`,
`@midnightntwrk/midnight-did-resolver-service`, and
`@midnightntwrk/midnight-did-manager-service`; all were unavailable on npmjs
at `1.0.0` on 2026-11-30. The npm organization administrators who operate the
`@midnightntwrk` scope own first-package creation, package publishing access,
and a Trusted Publisher connection for **each** package. The Resolver repository
administrators own the protected `npm-release` GitHub environment, reviewers,
workflow permissions and exact source branch. Identity release maintainers own
the packed payload/consumer evidence and the publication go/no-go. The
individual npm organization administrator and package-publisher bindings have
not been verified; do not infer them from GitHub repository access.

The local, unmerged stable npm preparation branch still names the old scope,
uses `MIDNIGHTCI_NPMJS_TOKEN`, and has no configured `npm-release` environment
on GitHub. Before direct new-scope publication, change the three package names,
internal dependency, publisher inventory and docs together; add an exact
`repository.url` to each publishable manifest; and verify scope access and
the chosen first-publish/bootstrap path. For Trusted Publishing, configure the
GitHub repository `midnightntwrk/midnight-did-resolver`, workflow filename
`release-npm.yml`, and protected environment `npm-release` in each package's
npm settings. Grant the exact publish and dist-tag actions used by the workflow.
The workflow needs `id-token: write` and a compatible npm CLI. The current
workspace `packageManager` is npm 10.9.11; npm's documented minimum is 11.5.1
for Trusted Publishing and 11.21.0 for OIDC dist-tag operations. Pin and test
the release job's actual CLI before replacing token authentication. These are
approval/setup gates, not evidence that a package or publisher already exists.

See [npm Trusted Publishers](https://docs.npmjs.com/trusted-publishers/) for
the current OIDC, workflow filename, environment, repository URL, and dist-tag
requirements. Keep bootstrap and stable publication as separately authorized
steps; no guessed version or tag may be published from this checklist.
