#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageFiles = [
  "package.json",
  "did-resolver-service/package.json",
  "did-manager-service/package.json",
  "secret-storage/package.json",
];

const didPackageVersion = "1.0.0";
const didPackageRefs = new Map([
  ["@midnightntwrk/midnight-did", didPackageVersion],
  ["@midnightntwrk/midnight-did-api", didPackageVersion],
  ["@midnightntwrk/midnight-did-contract", didPackageVersion],
  ["@midnightntwrk/midnight-did-domain", didPackageVersion],
  ["@midnightntwrk/midnight-did-jubjub-schnorr", didPackageVersion],
]);
const scopeMigratedRefs = new Map([
  ["@midnightntwrk/midnight-js-indexer-public-data-provider", "5.0.3"],
  ["@midnightntwrk/midnight-js-types", "5.0.3"],
  ["@midnightntwrk/midnight-js-fetch-zk-config-provider", "5.0.3"],
  ["@midnightntwrk/midnight-js-node-zk-config-provider", "5.0.3"],
  // Temporary exact candidate replaces the GPL codec chain until stable 4.0.2.
  ["@midnightntwrk/wallet-sdk-address-format", "4.0.2-canary.20261208123423-38c7ac3"],
  ["@midnightntwrk/wallet-sdk-hd", "4.0.0"],
]);

const readJson = (relativePath) =>
  JSON.parse(readFileSync(path.join(root, relativePath), "utf8"));

const failures = [];
const rootPackageJson = readJson("package.json");

if (rootPackageJson.dependencies?.["@midnight-ntwrk/contract"] !== undefined) {
  failures.push(
    "package.json must use the canonical DID contract dependency, not the legacy contract alias",
  );
}

if (rootPackageJson.overrides?.["@midnightntwrk/ledger-v9"] !== "1.0.2") {
  failures.push(
    "package.json overrides.@midnightntwrk/ledger-v9 must be 1.0.2 to keep DID API wallet WASM classes on one ledger instance",
  );
}

if (rootPackageJson.overrides?.["@midnight-ntwrk/midnight-js-network-id"] !== undefined) {
  failures.push("SDK5 uses explicit provider network identity, not the legacy network-id singleton");
}

for (const [packageName, expectedRef] of scopeMigratedRefs) {
  const legacyName = packageName.replace("@midnightntwrk/", "@midnight-ntwrk/");
  if (rootPackageJson.overrides?.[legacyName] !== undefined) {
    failures.push(`package.json overrides must not pin legacy ${legacyName}`);
  }
  if (rootPackageJson.overrides?.[packageName] !== undefined &&
      rootPackageJson.overrides[packageName] !== expectedRef) {
    failures.push(`package.json overrides.${packageName} must be ${expectedRef}`);
  }
}
for (const packageName of [
  "@midnightntwrk/midnight-js-indexer-public-data-provider",
  "@midnightntwrk/midnight-js-types",
  "@midnightntwrk/wallet-sdk-hd",
]) {
  if (rootPackageJson.overrides?.[packageName] !== scopeMigratedRefs.get(packageName)) {
    failures.push(`package.json overrides.${packageName} must pin the published new-scope cohort`);
  }
}

for (const [packageName, expectedRef] of didPackageRefs) {
  const dependencyRef = rootPackageJson.dependencies?.[packageName];
  const overrideRef = rootPackageJson.overrides?.[packageName];

  if (dependencyRef !== expectedRef) {
    failures.push(
      `package.json dependencies.${packageName} must be ${expectedRef}`,
    );
  }
  if (overrideRef !== expectedRef) {
    failures.push(
      `package.json overrides.${packageName} must be ${expectedRef}`,
    );
  }
}

for (const packageFile of packageFiles) {
  const packageJson = readJson(packageFile);
  for (const field of [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ]) {
    for (const [packageName, spec] of Object.entries(packageJson[field] ?? {})) {
      const runtimeVersion = scopeMigratedRefs.get(packageName)
        ?? (packageName === "@midnight-ntwrk/compact-runtime" ? "0.21.0"
        : packageName === "@midnightntwrk/ledger-v9" ? "1.0.2" : null);
      if (runtimeVersion !== null && spec !== runtimeVersion) {
        failures.push(`${packageFile} ${field}.${packageName} must use ${runtimeVersion}`);
      }
      const canonicalName = packageName.replace("@midnight-ntwrk/", "@midnightntwrk/");
      if (packageName !== canonicalName && scopeMigratedRefs.has(canonicalName)) {
        failures.push(`${packageFile} ${field} must use ${canonicalName}, not ${packageName}`);
      }
      if (["@midnight-ntwrk/ledger-v8", "@midnight-ntwrk/onchain-runtime-v3", "@midnight-ntwrk/midnight-js-network-id"].includes(packageName)) {
        failures.push(`${packageFile} must not directly operate through legacy ${packageName}`);
      }
      if (!didPackageRefs.has(packageName)) {
        continue;
      }

      if (packageFile === "package.json") {
        continue;
      }

      const expectedRef = didPackageRefs.get(packageName);
      if (spec !== expectedRef) {
        failures.push(
          `${packageFile} ${field}.${packageName} must use ${expectedRef} and rely on root overrides`,
        );
      }
    }
  }
}

const didLibDir = path.join(root, "libs", "midnight-did");
const remainingTarballs = existsSync(didLibDir)
  ? readdirSync(didLibDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".tgz"))
      .map((entry) => entry.name)
      .sort()
  : [];

if (remainingTarballs.length > 0) {
  failures.push(
    `libs/midnight-did must not contain checked-in DID tarballs: ${remainingTarballs.join(", ")}`,
  );
}

if (failures.length > 0) {
  console.error("[check-did-package-refs] DID package reference check failed:");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}
