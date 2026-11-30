# Resolver npm Trusted Publishing handoff

This is a draft for the resolver 1.0.0 release. Publication is gated on the
five `@midnightntwrk/midnight-did*` upstream packages at stable 1.0.0, the
resolver release commit on `main`, and the approvals below. RC packages are
compatibility checkpoints only.

## Exact package and artifact inventory

| Workspace | Public package | Required release asset |
| --- | --- | --- |
| `secret-storage` | `@midnightntwrk/midnight-did-secret-storage@1.0.0` | One `.tgz` containing `dist/index.js`, `dist/index.d.ts`, `README.md`, and `package.json` |
| `did-resolver-service` | `@midnightntwrk/midnight-did-resolver-service@1.0.0` | Same required runtime files |
| `did-manager-service` | `@midnightntwrk/midnight-did-manager-service@1.0.0` | Same required runtime files; exact `@midnightntwrk/midnight-did-secret-storage@1.0.0` dependency |

`npm run check:npm-release` checks manifests and pack contents. The release
workflow records each packed tarball, version, and SHA-1; rejects unexpected
names and duplicates; uploads the three immutable assets; and verifies the
registry SHA-1 before adding `latest`. It refuses to publish if an existing
version has different contents. The packed assets and registry metadata need
human inspection before approval.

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

The resolver repository administrator must create and protect the
`npm-release` GitHub environment, set appropriate required reviewers, and
verify branch restrictions. The release workflow requests `id-token: write`
only in its protected publish job, checks out the dispatched SHA from `main`,
and uses npm 11.21.0 on Node 24. It does not use an npm token in the normal
release path. The workspace's npm 10.9.11 pin remains for development; the
release job explicitly installs the CLI needed for OIDC publishing and
`dist-tag` operations.

The first publish of each new package needs a separate bootstrap by an
authorized npm organization maintainer because the Trusted Publisher mapping
cannot be established until the package exists. After the stable source,
upstream, and package contents are approved, use the *same* checked release
tarballs under the workflow's `staging-1-0-0` tag. Record the asset hashes and
registry `dist.shasum` values, then configure the four-field Trusted Publisher
mapping for every package. Confirm the mappings and GitHub environment before
the normal workflow is dispatched. Its preflight will verify that the existing
package versions have identical tarballs and can then promote `latest` with
OIDC. If any bootstrap tarball differs, stop and resolve the mismatch; npm
versions cannot be overwritten.

Release maintainers must supply the approval receipt and verify the stable DID
upstream versions and artifacts first. No bootstrap or normal workflow has
been run by this draft.

## Ledger/WASM cohort hold

This branch still consumes the published DID RC2 cohort and pins
`@midnightntwrk/ledger-v9@1.0.0` in both the secret-storage manifest and root
override. The lockfile resolves one Ledger 9 1.0.0 instance. The staged DID
Schnorr RC3 dependency reportedly requires Ledger 9 1.0.2, but RC3 is not yet
published for independent registry verification. Do not change only the
resolver override: first confirm the published stable DID API and Schnorr
manifests, then update the resolver's direct dependencies, override,
compatibility check, and lockfile as one cohort, with integration validation.
[Resolver issue #183](https://github.com/midnightntwrk/midnight-did-resolver/issues/183)
tracks this coordinated bump. Dependabot PR #181 closed because its RC2-era
lockfile conflicted with the explicit 1.0.0 override; that closure did not
reject the Ledger 9 security fixes.

See [npm's Trusted Publishers documentation](https://docs.npmjs.com/trusted-publishers/)
for the npm-side setup and CLI requirements.
