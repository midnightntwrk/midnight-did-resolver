// This file is part of midnightntwrk/midnight-did-resolver.
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

export const repository = "midnightntwrk/midnight-did-resolver";
export const registry = "https://registry.npmjs.org/";
export const packages = [
  ["secret-storage", "@midnightntwrk/midnight-did-secret-storage"],
  ["did-resolver-service", "@midnightntwrk/midnight-did-resolver-service"],
  ["did-manager-service", "@midnightntwrk/midnight-did-manager-service"],
];
export const upstreamPackages = [
  "@midnightntwrk/midnight-did",
  "@midnightntwrk/midnight-did-api",
  "@midnightntwrk/midnight-did-contract",
  "@midnightntwrk/midnight-did-domain",
  "@midnightntwrk/midnight-did-jubjub-schnorr",
];

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const stableVersion = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/u;
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: options.capture ? "pipe" : "inherit",
  });
  assert.equal(
    result.status,
    0,
    `${command} ${args.join(" ")} failed${options.capture ? `: ${result.stderr}` : ""}`,
  );
  return result.stdout?.trim();
};

export function validateManifests(
  repoRoot = root,
  { requireStableUpstream = false } = {},
) {
  const workspace = readJson(join(repoRoot, "package.json"));
  assert.match(
    workspace.version,
    stableVersion,
    "Workspace version must be stable SemVer",
  );
  const version = workspace.version;
  const manifests = new Map([[".", workspace]]);

  for (const [directory, expectedName] of packages) {
    const manifest = readJson(join(repoRoot, directory, "package.json"));
    manifests.set(directory, manifest);
    assert.equal(
      manifest.name,
      expectedName,
      `${directory}: unexpected package name`,
    );
    assert.equal(
      manifest.version,
      version,
      `${expectedName}: version must match the workspace`,
    );
    assert.notEqual(
      manifest.private,
      true,
      `${expectedName}: package must be publishable`,
    );
    assert.deepEqual(
      manifest.publishConfig,
      { access: "public", registry },
      `${expectedName}: public npmjs publication required`,
    );
    assert.deepEqual(
      manifest.repository,
      {
        type: "git",
        url: `git+https://github.com/${repository}.git`,
        directory,
      },
      `${expectedName}: repository identity must match the Trusted Publisher repository`,
    );
    assert.ok(
      manifest.files?.includes("dist/**") &&
        manifest.files?.includes("README.md") &&
        manifest.files?.includes("LICENSE"),
      `${expectedName}: explicit runtime files required`,
    );
    assert.deepEqual(
      readFileSync(join(repoRoot, directory, "LICENSE")),
      readFileSync(join(repoRoot, "LICENSE")),
      `${expectedName}: license must match the repository license`,
    );
    assert.equal(
      manifest.scripts?.prepack,
      "npm run build",
      `${expectedName}: prepack must build the package`,
    );
  }

  const manager = manifests.get("did-manager-service");
  assert.equal(
    manager.dependencies["@midnightntwrk/midnight-did-secret-storage"],
    version,
    "Manager must depend on the exact stable secret-storage version",
  );

  const upstreamVersions = new Set();
  for (const manifest of manifests.values()) {
    for (const field of ["dependencies", "devDependencies", "overrides"]) {
      for (const [name, value] of Object.entries(manifest[field] ?? {})) {
        if (upstreamPackages.includes(name) && typeof value === "string")
          upstreamVersions.add(value);
      }
    }
  }
  assert.equal(
    upstreamVersions.size,
    1,
    `Midnight DID dependencies must use one exact version, found: ${[...upstreamVersions].join(", ")}`,
  );
  const [upstreamVersion] = upstreamVersions;
  assert.ok(upstreamVersion, "Midnight DID dependency cohort is missing");
  assert.ok(
    /^\d+\.\d+\.\d+(?:-rc\d+)?$/u.test(upstreamVersion),
    "Midnight DID dependencies must be exact versions",
  );
  if (requireStableUpstream)
    assert.equal(
      upstreamVersion,
      version,
      "Stable release requires the matching stable Midnight DID version",
    );

  assert.equal(
    workspace.dependencies?.["@midnightntwrk/midnight-did-contract"],
    upstreamVersion,
    "Canonical contract dependency must match the DID cohort",
  );
  assert.equal(
    workspace.dependencies?.["@midnight-ntwrk/contract"],
    undefined,
    "Legacy contract alias must not be reintroduced",
  );
  return { version, upstreamVersion };
}

function checkContents() {
  validateManifests(root, {
    requireStableUpstream: process.env.REQUIRE_STABLE_UPSTREAM === "1",
  });
  const errors = [];
  for (const [directory, packageName] of packages) {
    const result = spawnSync(
      "npm",
      ["pack", "--dry-run", "--json", "--ignore-scripts"],
      {
        cwd: join(root, directory),
        encoding: "utf8",
      },
    );
    assert.equal(
      result.status,
      0,
      `${packageName}: npm pack failed: ${result.stderr}`,
    );
    const [packument] = JSON.parse(result.stdout);
    const files = packument.files.map(({ path }) => path);
    for (const required of [
      "package.json",
      "README.md",
      "LICENSE",
      "dist/index.js",
      "dist/index.d.ts",
    ]) {
      if (!files.includes(required))
        errors.push(`${packageName}: missing ${required}`);
    }
    const forbidden = files.filter(
      (path) =>
        /^(src|coverage|node_modules)\//u.test(path) ||
        /(?:^|\/)\w+\.test\./u.test(path),
    );
    if (forbidden.length > 0)
      errors.push(
        `${packageName}: development files included: ${forbidden.join(", ")}`,
      );
    console.log(
      `[npm-release] ${packageName}: ${files.length} files, ${packument.size} packed bytes`,
    );
  }
  assert.deepEqual(errors, [], errors.join("\n"));
}

function pack() {
  checkContents();
  const outputDirectory = resolve(
    root,
    process.env.NPM_ASSETS_DIR ?? "dist/release/npm",
  );
  rmSync(outputDirectory, { recursive: true, force: true });
  mkdirSync(outputDirectory, { recursive: true });
  for (const [directory, packageName] of packages) {
    console.log(`[npm-release] Packing ${packageName}`);
    run("npm", [
      "pack",
      `./${directory}`,
      "--pack-destination",
      outputDirectory,
    ]);
  }
  console.log(`[npm-release] Packed assets in ${outputDirectory}`);
}

const sha = (algorithm, bytes) => createHash(algorithm).update(bytes).digest("hex");
const artifactName = (version) => `midnight-did-resolver-npm-${version}`;

function archiveMetadata(path) {
  const result = spawnSync("tar", ["-xOf", path, "package/package.json"], {
    encoding: "utf8",
  });
  assert.equal(result.status, 0, `${path}: cannot read package manifest`);
  const manifest = JSON.parse(result.stdout);
  const license = spawnSync("tar", ["-xOf", path, "package/LICENSE"]);
  assert.equal(license.status, 0, `${path}: package LICENSE is missing`);
  assert.deepEqual(
    license.stdout,
    readFileSync(join(root, "LICENSE")),
    `${path}: package LICENSE differs from the repository license`,
  );
  return manifest;
}

export function verifyInventory(
  directory,
  sourceSha,
  version,
  { create = false } = {},
) {
  assert.match(sourceSha, /^[0-9a-f]{40}$/u, "Exact source SHA is required");
  const expectedNames = packages.map(([, name]) => name);
  const files = readdirSync(directory);
  const tarballs = files.filter((file) => file.endsWith(".tgz"));
  assert.equal(tarballs.length, packages.length, "Exactly three npm tarballs are required");
  const manifestPath = join(directory, "manifest.json");
  assert.deepEqual(
    [...files].sort(),
    (create ? tarballs : ["manifest.json", ...tarballs]).sort(),
    "Unexpected release files",
  );
  const recorded = create ? undefined : JSON.parse(readFileSync(manifestPath, "utf8"));
  const entries = tarballs.map((file) => {
    assert.match(file, /^[a-z0-9][a-z0-9._-]*\.tgz$/u, "Unsafe tarball filename");
    const path = join(directory, file);
    const bytes = readFileSync(path);
    const sha256 = sha("sha256", bytes);
    const sha1 = sha("sha1", bytes);
    if (!create) {
      const expected = recorded.entries?.find((entry) => entry.file === file);
      assert.equal(expected?.sha256, sha256, `${file}: SHA-256 mismatch`);
    }
    const packageManifest = archiveMetadata(path);
    assert.ok(expectedNames.includes(packageManifest.name), `${file}: unexpected package name`);
    assert.equal(packageManifest.version, version, `${file}: unexpected package version`);
    return {
      name: packageManifest.name,
      version,
      file,
      sha256,
      sha1,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  assert.deepEqual(entries.map(({ name }) => name).sort(), [...expectedNames].sort());
  const expected = { schema: "resolver-npm-release-v1", sourceSha, version, entries };
  if (create) {
    writeFileSync(manifestPath, `${JSON.stringify(expected, null, 2)}\n`);
  } else {
    assert.deepEqual(recorded, expected);
  }
  return entries;
}

export function validateArtifactMetadata(metadata, {
  artifactId,
  artifactDigest,
  runId,
  sourceSha,
  version,
}) {
  assert.match(artifactId, /^[1-9][0-9]*$/u, "Artifact ID is required");
  assert.match(artifactDigest, /^[0-9a-f]{64}$/u, "SHA-256 artifact digest is required");
  assert.match(runId, /^[1-9][0-9]*$/u, "Workflow run ID is required");
  assert.match(sourceSha, /^[0-9a-f]{40}$/u, "Exact source SHA is required");
  assert.equal(String(metadata.id), artifactId, "Artifact ID mismatch");
  assert.equal(metadata.name, artifactName(version), "Artifact name mismatch");
  assert.equal(metadata.expired, false, "Artifact expired");
  assert.equal(metadata.digest, `sha256:${artifactDigest}`, "Artifact digest mismatch");
  assert.equal(String(metadata.workflow_run?.id), runId, "Artifact run mismatch");
  assert.equal(metadata.workflow_run?.head_sha, sourceSha, "Artifact source mismatch");
  assert.equal(metadata.workflow_run?.head_branch, "main", "Artifact source branch mismatch");
}

async function verifyArtifact(version) {
  assert.equal(process.env.GITHUB_REPOSITORY, repository, "Unexpected GitHub repository");
  const artifactId = process.env.ARTIFACT_ID ?? "";
  const artifactDigest = process.env.ARTIFACT_DIGEST ?? "";
  assert.match(artifactId, /^[1-9][0-9]*$/u, "Artifact ID is required");
  assert.match(artifactDigest, /^[0-9a-f]{64}$/u, "SHA-256 artifact digest is required");
  const response = await fetch(
    `${process.env.GITHUB_API_URL}/repos/${repository}/actions/artifacts/${artifactId}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${process.env.GH_TOKEN}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    },
  );
  assert.equal(response.status, 200, "Cannot verify release artifact metadata");
  validateArtifactMetadata(await response.json(), {
    artifactId,
    artifactDigest,
    runId: process.env.GITHUB_RUN_ID ?? "",
    sourceSha: process.env.GITHUB_SHA ?? "",
    version,
  });
}

function npmJson(args) {
  return JSON.parse(
    run("npm", [...args, "--json", "--registry", registry], { capture: true }),
  );
}

function verifyRegistry(packageNames, version) {
  for (const packageName of packageNames) {
    const metadata = npmJson([
      "view",
      `${packageName}@${version}`,
      "version",
      "dist.integrity",
    ]);
    assert.equal(
      metadata.version,
      version,
      `${packageName}: registry version mismatch`,
    );
    assert.ok(metadata["dist.integrity"], `${packageName}: registry integrity missing`);
    const tags = npmJson(["view", packageName, "dist-tags"]);
    assert.equal(
      tags.latest,
      version,
      `${packageName}: latest must reference ${version}`,
    );
    console.log(`[npm-release] Verified ${packageName}@${version}`);
  }
}

function main(command) {
  const { version } = validateManifests(root, {
    requireStableUpstream: process.env.REQUIRE_STABLE_UPSTREAM === "1",
  });
  if (command === "check") checkContents();
  else if (command === "pack") pack();
  else if (
    command === "manifest" ||
    command === "verify-inventory" ||
    command === "inventory-tsv"
  ) {
    const entries = verifyInventory(
      resolve(root, process.env.NPM_ASSETS_DIR ?? "dist/release/npm"),
      process.env.GITHUB_SHA ?? "",
      version,
      { create: command === "manifest" },
    );
    if (command === "inventory-tsv")
      for (const { name, version: packageVersion, file, sha1 } of entries)
        console.log(`${name}\t${packageVersion}\t${join(process.env.NPM_ASSETS_DIR ?? "dist/release/npm", file)}\t${sha1}`);
  }
  else if (command === "verify-artifact") return verifyArtifact(version);
  else if (command === "verify-upstream")
    verifyRegistry(upstreamPackages, version);
  else if (command === "verify-published")
    verifyRegistry(
      packages.map(([, name]) => name),
      version,
    );
  else throw new Error(`Unknown npm release command: ${command ?? ""}`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    await main(process.argv[2]);
  } catch (error) {
    console.error(`[npm-release] ${error.message}`);
    process.exitCode = 1;
  }
}
