> [!NOTE]
> This page is generated from `did-manager-service/README.md` in the repository.
> Edit the source file instead of this generated page.
# @midnightntwrk/midnight-did-manager-service

Single-user web backend + minimal UI for managing Midnight DID lifecycle operations.

## Responsibilities

- Prepare a Midnight wallet funding address from a shared seed
- Persist local profiles and per-profile DID state
- Start a wallet session/runtime and execute DID lifecycle operations
- Manage verification methods, relations, services, aliases, and deactivation
- Expose a browser UI and a service API over the same orchestration layer

## UI Structure

- `/wallet`
  - setup notice
  - local profile selection
  - seed handling
  - funding preparation
  - NIGHT / tNIGHT and DUST balance visibility
  - start/close session state
- `/secret-storage`
  - local key generation
  - key import and deletion
  - key inventory
- `/did`
  - deploy/join DID contract
  - update DID state
  - inspect current DID document and metadata

## Data Model

- runtime setup is backend-controlled: `standalone`, `preprod`, or `mainnet`
- local profiles are user-selectable inside the configured setup
- seed modes:
  - `reuse`
  - `provided`
  - `generated`
- default secret backend:
  - encrypted file store via `secret-storage`

Persisted state includes:

- funding address
- known contract addresses
- current joined/deployed contract
- profile-specific Midnight private-state storage

The shared seed is held only in memory for the current manager process; it is
not written to `manager-session.json`. Back it up separately and supply it again
after a service restart. `reuse` selects a seed already loaded for the current
profile in the running process, not a seed recovered from disk. The secret-store
passphrase must also be entered again after every restart.

## Run

- Dev: `npm run dev -w @midnightntwrk/midnight-did-manager-service`
- Build: `npm run build -w @midnightntwrk/midnight-did-manager-service`
- Start: `npm run start -w @midnightntwrk/midnight-did-manager-service`
- Test: `npm run test -w @midnightntwrk/midnight-did-manager-service`
- Playwright: `npm run test:e2e -w @midnightntwrk/midnight-did-manager-service`
- Playwright standalone: `npm run test:e2e:standalone -w @midnightntwrk/midnight-did-manager-service`
- Playwright preprod funding: `npm run test:e2e:preprod -w @midnightntwrk/midnight-did-manager-service`

## Browser tests on NixOS or with packaged Chromium

By default, `./run.sh manager --strict` installs and uses Playwright's managed
Chromium. This default (including the runner's cache-unset behavior) is unchanged
for ordinary Linux and CI.

To opt into an existing packaged Chromium, set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an **absolute path to an executable file**.
Symlinks are supported. An explicitly empty, relative, missing, directory or
non-executable path fails validation in both the runner and Playwright config;
there is no fallback to a downloaded browser. Packaged browser versions are
caller-managed and may differ from Playwright's supported build.

From the repository root, for example on NixOS:

```bash
mkdir -p "$PWD/.midnight-test/playwright-cache"
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH="$HOME/.nix-profile/bin/chromium" \
PLAYWRIGHT_BROWSERS_PATH="$PWD/.midnight-test/playwright-cache" \
DID_MANAGER_SETUP=standalone \
./run.sh manager --strict
```

In custom-browser mode the runner preserves the caller's absolute
`PLAYWRIGHT_BROWSERS_PATH`, installs **only Playwright ffmpeg** there (required
for video), then runs the original standalone E2E tests. If the cache variable is
unset, the runner defaults it to `$PWD/node_modules/.cache/ms-playwright`, not the
global browser cache. An explicitly empty or relative cache path (including
Playwright's special `0` value) is rejected in custom mode. Use a writable,
run-owned cache directory; do not point it at another worker's cache.

The same browser setting works with direct Playwright commands. For those
commands, explicitly export the isolated cache and prepare ffmpeg first:

```bash
export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH="$HOME/.nix-profile/bin/chromium"
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.midnight-test/playwright-cache"
npm exec -w @midnightntwrk/midnight-did-manager-service -- playwright install ffmpeg
npm run test:e2e:standalone -w @midnightntwrk/midnight-did-manager-service
```

No assertions, test/expectation timeouts, workers, traces, screenshots or
retain-on-failure video settings change in custom mode. Existing packaged
Chromium157 was validated on the repair host; this is not a guarantee for every
Chromium/Playwright version combination. Docker is still required for standalone
tests; do not run these concurrently with another worker's local infrastructure.
Run `npm run test:playwright-browser` for browser/config/runner regression tests
without starting Docker or downloading a browser.

For a shared Docker daemon with exhausted automatic bridge address pools, set
`DID_MANAGER_TEST_IPAM_SUBNET` to a verified unused CIDR range before running
the strict standalone E2E test. Check existing Docker subnets and host routes
first. The opt-in `standalone.ipam.yml` overlay changes only default-network
IPAM; the isolated Compose project, services, ports, health checks, assertions,
and project cleanup are unchanged. Without the variable, ordinary automatic
allocation is used.

The manager's published DID API 1.0.0 dependency also needs its published
contract artifact directory selected explicitly for this local E2E run, as in
the hosted Service E2E job: set `MIDNIGHT_DID_ZK_CONFIG_PATH` to the absolute
`node_modules/@midnightntwrk/midnight-did-contract/dist/managed/did` path.
That directory contains `compiler/contract-info.json`; selecting it does not
alter the package or artifacts.

Open:
- UI: `http://127.0.0.1:3010/`
- API docs: `http://127.0.0.1:3010/docs`

Helpers:
- `./start-manager.sh`
- `./start-manager.sh --standalone`
- `./start-manager.sh --preprod`
- `./start-manager.sh --mainnet`

Shared infrastructure:
- preprod proof server compose: `infrastructure/preprod-proof-server.yml`

## Preprod flow

1. Start `./start-manager.sh --preprod`.
2. Open `/wallet`.
3. Choose a seed mode:
   - `reuse` to use a seed already loaded for this profile in the current manager process
   - `provided` to paste an existing seed
   - `generated` to create a new seed for funding
4. Click `Prepare funding`.
5. Copy the `Prepared funding address` from the UI.
6. If the response includes `generatedSeed`, back it up separately and use it to start the session. The UI copies it into the seed field and switches the mode to `provided`. The seed remains in process memory; the manager session file stores the funding address and profile metadata, not the seed. After a service restart, select `provided` and enter the same seed again.
7. Top up the address with `tNight`.
8. After funds arrive, click `Start Session`.
9. Confirm the wallet balances are visible on the wallet page:
   - `NIGHT / tNIGHT`
   - `DUST`
10. Move to `/did` and deploy or join a DID contract.

For preprod faucet funding:
- `https://faucet.preprod.midnight.network/`

Mainnet note:
- `--mainnet` now ships with defaults:
  - indexer HTTP: `https://indexer.mainnet.midnight.network/api/v4/graphql`
  - indexer WS: `wss://indexer.mainnet.midnight.network/api/v4/graphql/ws`
  - node: `https://rpc.mainnet.midnight.network`
  - proof server: `http://127.0.0.1:6300` (local)
- Mainnet has no faucet. Use the same seed as the funded Midnight Wallet account you intend to operate with.
- You can still override defaults through `DID_MANAGER_MAINNET_*` environment variables.

## Local data directory (`~/.midnight-did`)

Default manager storage root:

- `~/.midnight-did` (override with `DID_MANAGER_DATA_DIR`)

Structure (simplified):

```text
~/.midnight-did/
├─ did-manager-service.log
├─ manager-profiles.json
├─ profiles/<network>/<profile>/
│  ├─ manager-session.json
│  ├─ manager-secrets.json
│  ├─ wallet-state/<seedHash6>/
│  └─ midnight-level-db-ledger9/<seedHash16>/
└─ backup/wallet-state/<network>/<profile>/<timestamp>/
```

Stored data:

- profile/session metadata (funding address, contract addresses, preferences; no shared seed)
- encrypted secret-store data (`manager-secrets.json`)
- persisted wallet snapshots for reusable networks
- Midnight private state DB scoped by network/profile/seed
- migration/restore backups of wallet snapshots

Ledger9/SDK5 wallet snapshots include transaction-lifecycle state. Incompatible
snapshots are quarantined under
`backup/wallet-state/<network>/<profile>/<seedHash6>-incompatible-<uuid>/`
before a fresh sync; failure to preserve the old snapshot stops the unlock.
The new `midnight-level-db-ledger9` namespace leaves any legacy
`midnight-level-db` directory untouched; it does not migrate an old DID or its
private-state history automatically. Wallet snapshots and private-state files
are not a backup of the shared seed.

Treat this directory as sensitive local state and do not commit it.

## Main env vars

- `DID_MANAGER_HOST` (default `127.0.0.1`)
- `DID_MANAGER_PORT` (default `3010`)
- `DID_MANAGER_PUBLIC_ORIGIN` (optional exact HTTP(S) origin for a local TLS
  reverse proxy, such as `https://localhost:8443`). Keep the manager bound to
  `127.0.0.1`; this setting does not authenticate remote clients or permit a
  public deployment. The proxy must serve the browser UI from this origin.
  Forwarded headers are not trusted for the origin check.
- `DID_MANAGER_DATA_DIR` (default `~/.midnight-did`)
- `DID_MANAGER_SESSION_FILE`
- `DID_MANAGER_SECRET_FILE`
- Secret-store passphrase is entered in the browser when starting a session; it is required after every restart and is not configured by the service.
- `DID_MANAGER_REMEMBER_UNLOCKED` (`true|false`)
- `DID_MANAGER_SETUP` (`standalone|preprod|mainnet`)
- `DID_MANAGER_LOG_FILE`

## Main Source Files

- `src/index.ts`
- `src/app.ts`
- `src/manager.ts`
- `src/manager/`
- `src/http/`
- `src/ui/`
- `src/wallet-state-store.ts`

## Related docs

- docs site service page:
  - `/services/did-manager-service`
- docs site architecture page:
  - `/architecture/did-manager-service`
