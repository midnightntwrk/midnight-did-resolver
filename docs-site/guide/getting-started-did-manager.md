# DID Manager Getting Started

This guide walks through the complete DID Manager flow and links each step to the detailed workspace documentation.

> **Demo boundary:** Midnight DID Manager is a browser-only demo application,
> not a production wallet or public DID control plane. It is intended to run
> on localhost. Its DID CRUD operations demonstrate flows that a real
> issuer/verifier should own in its bootstrap or business logic. The secret
> store requires its passphrase again after every restart; recovery is not
> implemented in this release. State-changing browser requests must come from
> the manager's own origin; cross-origin requests are rejected.

## Before you start

1. Start the manager:

```bash
./start-manager.sh --standalone
# or
./start-manager.sh --preprod
# or
./start-manager.sh --mainnet
```

2. Open the UI at `http://127.0.0.1:3010/wallet`.
3. Keep the API docs open in a second tab at `http://127.0.0.1:3010/docs`.

For a local HTTPS reverse proxy, keep the manager listener on `127.0.0.1` and
set `DID_MANAGER_PUBLIC_ORIGIN` to the exact browser origin, for example
`https://localhost:8443`. The proxy must serve the UI from that origin. The
manager does not trust `X-Forwarded-Proto` by default and remains a localhost
demo, not a remotely accessible control plane.

## Quick flow

1. Configure profile and seed on **Wallet Setup**.
2. Prepare funding and fund the unshielded address.
3. Start the wallet session and wait for `Ready`.
4. Open **Secret Storage** and create/import a key.
5. Open **DID Management** and deploy/join a DID contract.
6. Publish verification methods for the key types you want to demo (`Ed25519`, `Jubjub`, `P-256`).
7. Open **Sign & Verify** and test detached signing and verification.
8. Optionally switch to another profile and verify using the absolute `verificationMethodId`.
9. Return to **DID Management** for additional methods/services/aliases.

## Detailed guides

- [Wallet Setup workspace](/services/wallet-setup)
- [Secret Storage workspace](/services/secret-storage-workspace)
- [Sign & Verify workspace](/services/sign-verify-workspace)
- [DID Management workspace](/services/did-management-workspace)

## Seed model

The manager intentionally uses one shared seed for wallet continuity and DID continuity.

| Seed mode | Meaning | Typical usage |
| --- | --- | --- |
| `reuse` | Use stored seed from active profile | Enabled only after `Prepare funding` has stored a seed for this profile |
| `provided` | Paste explicit seed | Recover known wallet/profile |
| `generated` | Create new seed | New profile bootstrap |

For a brand new profile, `reuse` is intentionally disabled until `Prepare funding` succeeds.

When `generated` is used for `Prepare funding`, the UI stores the generated seed in the seed field and switches to `provided` mode so `Start Session` uses the same seed deterministically.

## Common operator checklist

1. Confirm active setup and profile in top-right profile panel.
2. Confirm `Seed continuity` shows stored or prepared seed status.
3. Confirm funding address exists before opening faucet.
4. Confirm wallet session phase reaches `Ready` before DID operations.
5. Confirm DID contract is `Joined` before mutating DID document.
6. Use `Close session` when you want to explicitly release backend resources and start from a clean session-closed state.

Mainnet funding note:
- Wallet Setup intentionally hides faucet for `mainnet`.
- Use the same seed as an already funded Midnight Wallet account.

## Troubleshooting

### Prepare funding appears to do nothing

- Check `Last API Result` and operation log for accepted operation id.
- Check `/api/operations/current` to verify the operation is running.
- Confirm you clicked `Use profile` if you typed a new profile name.
- On preprod, ensure endpoint/proof server reachability.

### Start Session remains in sync/funding states

- Check wallet balance panel (`NIGHT / tNIGHT`, `DUST`).
- Check faucet funding actually reached the prepared address.
- Check backend state panel for phase and last error.
- Use `Close session` to abort current runtime activity, then restart from `Prepare funding` or `Start Session`.

### Seed mode changes after generated flow

This is expected after successful generated prepare/start-session: generated seed is copied into the seed field and mode switches to `provided` to preserve continuity for the next action.
