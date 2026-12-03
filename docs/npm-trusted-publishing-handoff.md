# Resolver npm Trusted Publishing handoff

This is a draft for the resolver 1.0.0 release. Publication is gated on the
five `@midnightntwrk/midnight-did*` upstream packages at stable 1.0.0, the
resolver release commit on `main`, and the approvals below. RC packages are
compatibility checkpoints only.

## Current setup status (2026-12-02)

The five upstream DID packages are published at stable `1.0.0` from signed
source `1a8142ef572990c61235186f59d7820d74085501`. The matching release
archive and GHCR bundle have the same artifact digests. The upstream version
prerequisite is satisfied; resolver publication still depends on the controls
and reviewed `main` source below.

GitHub lists no release environments for `midnightntwrk/midnight-did-resolver`,
so `npm-release` and its required reviewer protection are not configured.
The public npm registry returns 404 for all three resolver package names below;
the approved bootstrap packages and their Trusted Publisher mappings do not
yet exist. These are release prerequisites for the repository administrator,
SRE release owner, and npm organization maintainer. Record the bootstrap
tarball hashes, npm tags, environment protection, Trusted Publisher mappings,
and approver receipts in the release handoff before dispatching stable
publication. This stable upstream intake does not authorize or perform
bootstrap publication or environment changes.

## Exact package and artifact inventory

| Workspace | Public package | Required release asset |
| --- | --- | --- |
| `secret-storage` | `@midnightntwrk/midnight-did-secret-storage@1.0.0` | One `.tgz` containing `dist/index.js`, `dist/index.d.ts`, `README.md`, `LICENSE`, and `package.json` |
| `did-resolver-service` | `@midnightntwrk/midnight-did-resolver-service@1.0.0` | Same required runtime files |
| `did-manager-service` | `@midnightntwrk/midnight-did-manager-service@1.0.0` | Same required runtime files; exact `@midnightntwrk/midnight-did-secret-storage@1.0.0` dependency |

`npm run check:npm-release` checks manifests, the repository license, and pack
contents. The unprivileged preparation job builds, tests, packs, and uploads
the three tarballs with a source-bound SHA-256/SHA-1 manifest. After environment
approval, the protected publisher checks the artifact ID, SHA-256 digest,
workflow run, source SHA, package identities, versions, licenses, and tarball
checksums before contacting npm. It verifies the registry SHA-1 before adding
`latest`. It stops if any target stable version
already exists, regardless of contents, because equality of tarball bytes does
not prove protected OIDC publication or provenance. The packed assets and
registry metadata need human inspection before approval. The **first stable
`1.0.0` publish** must
occur in this protected OIDC workflow with `--provenance`; do not use the
stable tarballs for account-backed package creation.

## Ownership and settings to establish

The npm organization owner or package maintainer must confirm control of the
`@midnightntwrk` scope and the ability to create all three names. For each
package, configure a GitHub Actions Trusted Publisher with:

| npm setting | Exact value |
| --- | --- |
| GitHub organization | `midnightntwrk` |
| Repository | `midnight-did-resolver` |
| Workflow filename | `release-npm.yml` |
| Environment | `npm-release` |
| Allowed actions | Direct `npm publish` and `npm dist-tag` only; staging permission is inherent |

The resolver repository administrator must create and protect the
`npm-release` GitHub environment, set appropriate required reviewers, and
verify branch restrictions. The release workflow requests `id-token: write`
only in its protected publish job, after unprivileged build and pack jobs
succeed. Both jobs check out the exact dispatched SHA from `main` and pin Node
24.23.0 with bundled npm 11.21.3, which supports OIDC publishing and
`dist-tag` operations. The publisher does not install the workspace dependency
graph or run package build scripts. It does not use an npm token in the normal
release path. The workspace's npm pin remains for development.

The first publish of each new package needs a separate **approved bootstrap
prerelease** because npm requires a package to exist before its Trusted
Publisher can be configured. Prepare and review a minimal, clearly marked
`0.0.0-bootstrap.0` tarball for each exact package name; verify its manifest,
files, and hash before publication. An npm organization member with package
creation and publish rights must publish each bootstrap package under the
non-latest `bootstrap` dist-tag using interactive account authentication and
2FA (or an explicitly approved, narrowly scoped granular token with the
required publishing permission and 2FA setting). Verify the registry version,
`bootstrap` tag, tarball hash, public access, and absence of a bootstrap
`latest` tag. The authorized npm maintainer must inspect the actual tags after
creation: other newly bootstrapped DID packages currently expose both
`bootstrap` and `latest` at `0.0.0-bootstrap.0`, so `--tag bootstrap` alone is
not accepted as proof. If `latest` points to the bootstrap version, stop and
escalate the tag correction for an approved maintainer action before any
stable release dispatch. Do not alter DID or other legacy package tags as
part of this resolver handoff. Keep bootstrap receipts separate from the real
release assets. **No `1.0.0` version is published in this step.**

After bootstrap, an npm maintainer with package write access and account 2FA
must configure the exact Trusted Publisher mapping for every package. Enable
direct publish and dist-tag rights for this workflow; do not grant unrelated
permissions. Confirm each mapping and the protected GitHub environment before
dispatch. The first OIDC publish must validate the mapping within npm's
two-day window. The protected workflow will then publish each real `1.0.0`
tarball with OIDC and provenance under `staging-1-0-0`, verify the registry
SHA-1, and promote `latest` with OIDC dist-tag operations. If a publish fails
partway through the three packages, stop for an explicit recovery and
provenance review; the workflow cannot be rerun automatically over an existing
version. A separately authorized recovery must verify, for each existing
version, its exact package coordinate and tarball bytes, npm provenance signer
and protected workflow identity, source `main` ref and SHA, and the specific
signed run attempt. Do not relax the workflow preflight based only on matching
`dist.shasum`. npm versions cannot be overwritten. After the OIDC release is
verified, remove temporary bootstrap publishing credentials and restrict
traditional token access.

Release maintainers must supply the approval receipt and verify the stable DID
upstream versions and artifacts first. No bootstrap or normal workflow has
been run by this draft.

## Ledger/WASM cohort hold

This branch consumes the published DID stable `1.0.0` cohort and pins
`@midnightntwrk/ledger-v9@1.0.2` in both the secret-storage manifest and root
override. The published stable DID API and Schnorr manifests have been checked;
the resolver's direct dependencies, overrides, compatibility guard, lockfile and
artifact smoke are updated as one cohort, subject to exact-head integration CI.
[Resolver issue #183](https://github.com/midnightntwrk/midnight-did-resolver/issues/183)
tracks the stable recheck. Dependabot PR #181 closed because its RC2-era
lockfile conflicted with the then-explicit 1.0.0 override; that closure did
not reject the Ledger 9 security fixes now included in this stable intake.

See [npm's Trusted Publishers documentation](https://docs.npmjs.com/trusted-publishers/)
for the npm-side setup and CLI requirements.
