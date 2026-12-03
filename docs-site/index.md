# Midnight DID Resolver

This repository owns the resolver-facing runtime around the `did:midnight` method:

- TypeScript resolver service for REST, Swagger, and UI use.
- DID manager service for wallet-backed DID lifecycle operations.
- Secret-storage package for local key custody, signing, verification, and HD derivation.

The core DID contract, domain model, and API packages remain in [`midnight-did`](https://github.com/midnightntwrk/midnight-did). This repository consumes the exact public `@midnightntwrk/*@1.0.0` Ledger 9 DID cohort from npmjs. See the [Ledger 9 compatibility and migration profile](/guide/ledger9-migration).

> [!IMPORTANT]
> When upgrading from Midnight DID 0.6.0 or earlier, invalidate cached or
> persisted DID Documents, re-resolve ledger-backed DIDs, and rebuild JWK
> thumbprints and JWK-derived identifiers. The canonical fixed-width
> big-endian Jubjub JWK projection introduced in DID 0.7.0 remains in 1.0.0.

## Quick Commands

```bash
npm ci
./run.sh --light --strict
./run.sh docs
```

Use [Local Development](/guide/local-development) for setup details.
