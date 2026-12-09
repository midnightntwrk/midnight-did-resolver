// This file is part of midnightntwrk/midnight-did-resolver.
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const expiresOn = "2026-12-23"; // Inclusive, UTC.
const approved = new Map([
  ["@substrate/connect", "0.8.11"],
  ["@substrate/connect-known-chains", "1.10.3"],
  ["@substrate/connect-extension-protocol", "2.2.2"],
]);

const today = new Date().toISOString().slice(0, 10);
assert.ok(today <= expiresOn, `Polkadot license exception expired after ${expiresOn} UTC`);

const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
const root = JSON.parse(readFileSync("package.json", "utf8"));
const manager = JSON.parse(readFileSync("did-manager-service/package.json", "utf8"));
const config = readFileSync("osv-scanner.toml", "utf8");
const overrides = config.split(/^\[\[PackageOverrides\]\]\s*$/m).slice(1);
const ignored = overrides.filter((block) => /^license\.ignore\s*=\s*true\s*$/m.test(block));
assert.equal(ignored.length, approved.size, "Unexpected number of ignored package licenses");

for (const block of ignored) {
  const fields = new Map([...block.matchAll(/^(name|version|ecosystem)\s*=\s*"([^"]+)"\s*$/gm)]
    .map((match) => [match[1], match[2]]));
  const field = (key) => {
    const value = fields.get(key);
    assert.ok(value, `Missing ${key} in license exception`);
    return value;
  };
  const name = field("name");
  const version = field("version");
  assert.equal(field("ecosystem"), "npm");
  assert.equal(approved.get(name), version, `Unapproved license exception: ${name}@${version}`);
  const installed = lock.packages[`node_modules/${name}`];
  assert.equal(installed?.version, version, `Lockfile version changed for ${name}`);
  assert.equal(installed?.optional, true, `${name} is no longer an optional dependency`);
  approved.delete(name);
}

assert.equal(approved.size, 0, "An approved license exception is missing");

// The official, provenance-attested wallet canary contains the merged codec
// fix. Keep this temporary exact pin visible until stable 4.0.2 is published.
const addressFormat = "@midnightntwrk/wallet-sdk-address-format";
const canary = "4.0.2-canary.20261208123423-38c7ac3";
const integrity = "sha512-B8hmtkIX0rp2GUrHLVU86v9ZWnhwWQRGPkcCXnAAvec3mr8ZKcLaW5pg9rDZQT1XVHMGbkacWvUyss7j7oR44A==";
assert.equal(root.overrides[addressFormat], canary, "Temporary wallet override changed");
assert.equal(manager.dependencies[addressFormat], canary, "Manager wallet pin changed");
assert.equal(lock.packages[`node_modules/${addressFormat}`]?.version, canary, "Wallet lockfile version changed");
assert.equal(lock.packages[`node_modules/${addressFormat}`]?.integrity, integrity, "Wallet tarball integrity changed");
assert.ok(!Object.keys(lock.packages).some((path) => path.includes("node_modules/@subsquid/")),
  "GPL @subsquid chain reappeared in package-lock.json");
console.log(`License exceptions valid through ${expiresOn} UTC`);
