# Publishing

The [public docs site](https://midnightntwrk.github.io/midnight-did-resolver/)
is built with VitePress and deployed through GitHub Pages for this repository.

## Local build

```bash
npm install
npm run docs:build
```

The local preview server uses the root path:

```bash
npm run docs:preview
```

## GitHub Pages behavior

When the docs workflow runs on GitHub Actions, the VitePress `base` path is set automatically from the repository name.

For this repository that means:

- local: `/`
- GitHub Pages: `/midnight-did-resolver/`

The config is implemented in:

- `docs-site/.vitepress/config.ts`

## Deployment workflow

The workflow:

1. checks out the repository
2. installs the Compact toolchain used by generated API documentation
3. installs dependencies with `npm ci`
4. syncs repository markdown into internal docs pages
5. generates API reference from TypeScript entry points
6. builds the site with `npm run docs:build`
7. uploads the VitePress output as a Pages artifact on publishable `main` runs
8. deploys it to GitHub Pages on publishable `main` runs

Workflow file:

- `.github/workflows/docs.yml`

## Repository settings

GitHub Pages must be configured to use the workflow-based deployment model.

Repository configuration:

1. Open `Settings -> Pages`
2. In `Build and deployment`
3. Set `Source` to `GitHub Actions`

Do not use the older `Deploy from a branch` mode for this repository.

Reason:

- the docs site has a build step
- the build also generates:
  - mirrored source markdown pages
  - TypeDoc API reference
- the recommended GitHub Pages flow for this is artifact deployment through Actions, not pushing built files to a `gh-pages` branch

## Branch behavior

- pushes to `main`:
  - build and deploy
- pushes to `develop`:
  - build only; Pages configuration, artifact upload, and deploy are skipped
- pull requests targeting `main` or `develop`:
  - build only; Pages configuration, artifact upload, and deploy are skipped
- `workflow_dispatch`:
  - build on the selected ref
  - deploy only when the selected ref is `main`

This keeps manual docs verification available on branches without accidentally publishing preview content as the production Pages site.

## Release branch promotion and reconciliation

`develop` is the integration branch and `main` is the release branch. Use a
reviewed, squash-merged promotion PR targeting `main` for each release. The
promotion PR must identify the exact tested `develop` source and compare its
source tree with the proposed `main` tree; any release-only changes, including
changelog cuts, must be explicit in that PR. Re-run the required checks against
the actual `main`-target PR head. A tested `develop` commit does not qualify a
different promotion commit by itself. Publication requires its own approval.

Keep `CHANGELOG.md` byte-identical across the two branches after reconciliation.
Make each release cut on `develop`. If the `main` promotion branch is based on
`main` history rather than `develop` history, cherry-pick the cut into that
same promotion PR; when staging a complete source snapshot, verify that it
already contains the cut. Review both versions before merging and preserve
historical sections during conflict resolution. If a release-only metadata
correction is made on `main`, bring it back in the reconciliation PR before
further release work proceeds on `develop`.

Immediately after the promotion merges, open a signed PR targeting `develop`
named `chore: attach main history after <version>`. Start it from the latest
`develop`, merge the new `main` commit into it without squashing, and resolve
conflicts while preserving the reviewed release tree and any subsequent
integration work. Require `main` to be an ancestor of the PR head, compare the
two `CHANGELOG.md` files byte for byte, and run current-base CI. Merge this
reconciliation PR before treating new `develop` work as stable. The history
merge records the squash promotion commit, so the next promotion starts from a
known common ancestor.

Resetting `develop` to `main` is closed as a strategy: the branch protection
rules disallow force pushes and deletion, including for admins. A regular
history merge through a reviewed PR preserves that protection. This policy
does not change required checks, branch rules, tags, or registry permissions.

## Docker publication policy

The channel-aware `.github/workflows/release-docker.yml` in this source is
manual-only. It does not publish on pushes, merges or `v*` tags. Inspect the
workflow at the selected ref before planning a release; this documentation does
not itself authorize publication. Existing tags, images and historical
signature identities are not rewritten or removed.

Stable `1.0.0` was published from the reviewed `main` source
`0997393fa4777c37c3aa07798591db4b2fca028e` after `docker-release`
environment approval. Root, resolver, manager and secret-storage manifests use
base version `1.0.0`. Source promotion and image publication are separate steps.
After promotion, attach the `main` history to `develop` as described above.

### Inputs and source eligibility

| Channel | Exact allowed source refs | Required full version | Tags on **each** service image |
| --- | --- | --- | --- |
| `rc` | `refs/heads/develop` or `refs/heads/main` | `X.Y.Z-rc.N` | Exact version only; never `latest` |
| `release` | `refs/heads/main` only | `X.Y.Z` | Exact version and `latest` |

Both `channel` and `version` are required. `channel` defaults to `rc` in the UI,
not in runtime validation. There is no implicit version fallback. Base components
must be canonical decimal integers (`0` or a nonzero digit followed by digits).
The RC index must be positive with no leading zero: `1.0.0-rc.1` is valid;
`1.0.0-rc.0`, `1.0.0-rc.01`, `1.0.0-rc1`, `v1.0.0`, whitespace, build metadata
and other prerelease suffixes are rejected. The full version tag must be at most
128 characters. The base (`1.0.0` in this example) must match all four checked-in
versions: root, resolver, manager and secret-storage `package.json`. The docs
workspace is unversioned and excluded. The workflow does not rewrite package
manifests: image tags and OCI version labels use the full publication version;
package manifests retain the matching base version.

`platforms` remains optional, defaulting to `linux/amd64,linux/arm64`; only those
Linux architectures are supported. Keep both unless a separately approved
release plan specifies otherwise. Both images have coherent versions:

- `ghcr.io/midnightntwrk/midnight-did-resolver-service:<version>`
- `ghcr.io/midnightntwrk/midnight-did-manager-service:<version>`

Command shapes for **future, separately approved releases on verified refs**.
Replace the version placeholders with an unused version matching all four
checked-in package base versions:

```bash
# RC syntax example.
gh workflow run release-docker.yml --ref develop -f channel=rc -f version=X.Y.Z-rc.N

# Stable dispatch only after approval and verified main promotion.
# Never dispatch release from develop.
gh workflow run release-docker.yml --ref main -f channel=release -f version=X.Y.Z
```

Dispatch selects an allowed branch, not a tag, arbitrary SHA or nested/lookalike
branch. GitHub records the branch commit as the run's source SHA; checkout and
both local Docker build contexts use **that exact commit**, even if the branch
moves afterwards. Workflow ref/SHA, checked-out HEAD, tracked source integrity,
workspace versions and canonical tags are revalidated at publication/signing
boundaries. Both images receive OCI revision/source/version labels. The run
summary records source ref/SHA, channel, version, platforms and both final index
digests. Inspect the recorded SHA and required checks against the reviewed
release plan; branch eligibility alone is not authorization.

Both services are first built under source/version-specific staging tags. The
workflow refuses an existing exact-version tag, verifies signatures, per-platform
SPDX SBOM and SLSA provenance attestations, scans every requested platform for
HIGH/CRITICAL vulnerabilities, and checks `/health` from each digest-pinned
container. Only then does it assign and verify the two exact-version tags. For
stable releases, it assigns `latest` to both images only after both version tags
verify. The registry tag updates remain sequential; if a later update fails,
the run fails and must be investigated before consumers treat the version as
released. Never blindly rerun it or overwrite an exact-version tag.

For refs containing the new workflow, branch pushes, merges and `v*` tag pushes
cannot trigger Docker publication. Ordinary CI, security scanning and the
separate Pages workflow retain their existing triggers. Git tags are no longer
a publication mechanism in the changed workflow; any release-record/tag policy
remains a separately authorized concern.

### Stable promotion and approval prerequisites

`develop` RC eligibility removes the need to promote unfinished work merely to
obtain an RC image. It does **not** replace the stable `develop` → `main`
review/promotion process. Follow the [release branch promotion and
reconciliation](#release-branch-promotion-and-reconciliation) policy, review
the exact resulting `main` commit, and retain evidence for both images. Do not
equate a tested `develop` SHA with a later squashed/merged `main` SHA. The
post-promotion history reconciliation described in
[#137](https://github.com/midnightntwrk/midnight-did-resolver/issues/137)
is a separate reviewed PR targeting `develop`.

Publication eligibility is not release approval. Preserve signed commits,
code-owner/release reviews, branch protections, registry permissions and all
security gates. Configure the `docker-release` environment with named reviewers
and an explicit `main` branch policy before stable dispatch. Its approval must
occur before the staging job starts. `docker-rc` is separate so a develop RC
does not consume a stable release approval.

The broader release follow-up obligations in
[#109](https://github.com/midnightntwrk/midnight-did-resolver/issues/109) and
[#92](https://github.com/midnightntwrk/midnight-did-resolver/issues/92) still apply:
reviewed/reconciled source, both-platform vulnerability scans and explicit risk
acceptances, immutable exact-version policy, staged two-service publication,
verified signatures/SBOM/provenance, digest-pinned runtime/restart/persistence
checks, and an authoritative release evidence/rollback record. GitHub Container
Registry cannot move both image tags in one transaction; the workflow minimizes
the partial-publication window and withholds `latest` until both exact tags
verify. A failed run is not a completed release. This workflow does not itself
create a GitHub Release or prove manager persistence across restart. The
[1.0.0 release record](https://github.com/midnightntwrk/midnight-did-resolver/releases/tag/v1.0.0)
and [publication run](https://github.com/midnightntwrk/midnight-did-resolver/actions/runs/48387718284)
record the completed publication; track any remaining runtime and rollback
evidence in the linked issues.
Binary/artifact scope in [#40](https://github.com/midnightntwrk/midnight-did-resolver/issues/40)
is also separate. Passing non-publishing tests is not publication evidence.

## Container image verification

Both image builds retain maximum provenance and SBOM attestations; the workflow
keylessly signs and verifies their multi-architecture index digests. For a new
manual publication, use the **literal workflow identity for its authorized source
ref**, the exact source SHA and GitHub Actions issuer. For example, a develop RC:

```bash
SOURCE_SHA='<full source SHA from the approved run>'
IDENTITY='https://github.com/midnightntwrk/midnight-did-resolver/.github/workflows/release-docker.yml@refs/heads/develop'

cosign verify \
  "ghcr.io/midnightntwrk/midnight-did-resolver-service@sha256:<resolver-digest>" \
  --certificate-identity "$IDENTITY" \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com' \
  --certificate-github-workflow-sha "$SOURCE_SHA" \
  --certificate-github-workflow-trigger workflow_dispatch

cosign verify \
  "ghcr.io/midnightntwrk/midnight-did-manager-service@sha256:<manager-digest>" \
  --certificate-identity "$IDENTITY" \
  --certificate-oidc-issuer 'https://token.actions.githubusercontent.com' \
  --certificate-github-workflow-sha "$SOURCE_SHA" \
  --certificate-github-workflow-trigger workflow_dispatch
```

For an approved main RC or stable run, use exactly:

```bash
IDENTITY='https://github.com/midnightntwrk/midnight-did-resolver/.github/workflows/release-docker.yml@refs/heads/main'
```

Then run both verification commands with that identity, that run's exact source
SHA and digests. Do not broaden the identity to trust arbitrary branches/tags.
The pinned installer selects Cosign v2.6.1, which supports these SHA/event checks.
Verify the published attestations and run both digest-pinned services separately
before deployment; signature verification alone does not prove release readiness.
Historical artifacts need their actual historical identity/evidence and must not
be presented as newly signed or validated by this implementation.
