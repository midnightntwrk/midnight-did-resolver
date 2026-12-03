// This file is part of midnightntwrk/midnight-did-resolver.
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parse } from "yaml";

import {
  packages,
  upstreamPackages,
  validateArtifactMetadata,
  validateManifests,
  verifyInventory,
} from "./npm-release.mjs";

const sourceRoot = new URL("../", import.meta.url);

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "resolver-npm-release-"));
  cpSync(
    new URL("../package.json", import.meta.url),
    join(root, "package.json"),
  );
  cpSync(new URL("../LICENSE", import.meta.url), join(root, "LICENSE"));
  for (const [directory] of packages) {
    cpSync(
      new URL(`../${directory}/package.json`, import.meta.url),
      join(root, directory, "package.json"),
      { recursive: true },
    );
    cpSync(
      new URL(`../${directory}/LICENSE`, import.meta.url),
      join(root, directory, "LICENSE"),
    );
  }
  return root;
}

function mutate(root, path, change) {
  const fullPath = join(root, path);
  const value = JSON.parse(readFileSync(fullPath, "utf8"));
  change(value);
  writeFileSync(fullPath, `${JSON.stringify(value, null, 2)}\n`);
}

test("current stable dependency cohort is release-policy eligible", (t) => {
  const root = fixture();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.deepEqual(validateManifests(root, { requireStableUpstream: true }), {
    version: "1.0.0",
    upstreamVersion: "1.0.0",
  });
});

test("RC upstream remains pack-ready but cannot pass the stable release gate", (t) => {
  const root = fixture();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const path of [
    "package.json",
    ...packages.map(([directory]) => `${directory}/package.json`),
  ]) {
    mutate(root, path, (manifest) => {
      for (const field of ["dependencies", "devDependencies", "overrides"]) {
        for (const name of upstreamPackages) {
          if (manifest[field]?.[name] === "1.0.0") {
            manifest[field][name] = "1.0.0-rc4";
          }
        }
      }
    });
  }
  assert.deepEqual(validateManifests(root), {
    version: "1.0.0",
    upstreamVersion: "1.0.0-rc4",
  });
  assert.throws(
    () => validateManifests(root, { requireStableUpstream: true }),
    /matching stable Midnight DID/u,
  );
});

test("publication metadata and exact internal dependency are mandatory", (t) => {
  const root = fixture();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mutate(root, "secret-storage/package.json", (manifest) => {
    manifest.private = true;
  });
  assert.throws(() => validateManifests(root), /must be publishable/u);
  mutate(root, "secret-storage/package.json", (manifest) => {
    delete manifest.private;
  });
  mutate(root, "did-manager-service/package.json", (manifest) => {
    manifest.dependencies["@midnightntwrk/midnight-did-secret-storage"] = "*";
  });
  assert.throws(() => validateManifests(root), /exact stable secret-storage/u);
  mutate(root, "did-manager-service/package.json", (manifest) => {
    manifest.dependencies["@midnightntwrk/midnight-did-secret-storage"] = "1.0.0";
  });
  mutate(root, "secret-storage/package.json", (manifest) => {
    manifest.repository.url = "git+https://github.com/other/repo.git";
  });
  assert.throws(() => validateManifests(root), /Trusted Publisher repository/u);
});

test("each publishable package carries the repository license", (t) => {
  const root = fixture();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "secret-storage", "LICENSE"), "wrong license\n");
  assert.throws(() => validateManifests(root), /license must match/u);
});

test("publisher accepts only the prepared artifact from this run and source", () => {
  const expected = {
    artifactId: "123",
    artifactDigest: "a".repeat(64),
    runId: "456",
    sourceSha: "b".repeat(40),
    version: "1.0.0",
  };
  const metadata = {
    id: 123,
    name: "midnight-did-resolver-npm-1.0.0",
    expired: false,
    digest: `sha256:${"a".repeat(64)}`,
    workflow_run: { id: 456, head_sha: "b".repeat(40), head_branch: "main" },
  };
  validateArtifactMetadata(metadata, expected);
  for (const [path, value] of [
    ["id", 124],
    ["name", "wrong"],
    ["expired", true],
    ["digest", `sha256:${"c".repeat(64)}`],
    ["workflow_run", { ...metadata.workflow_run, id: 457 }],
    ["workflow_run", { ...metadata.workflow_run, head_sha: "c".repeat(40) }],
    ["workflow_run", { ...metadata.workflow_run, head_branch: "develop" }],
  ]) {
    assert.throws(() => validateArtifactMetadata({ ...metadata, [path]: value }, expected));
  }
});

test("release inventory detects changed tarballs and unexpected files", (t) => {
  const root = mkdtempSync(join(tmpdir(), "resolver-npm-inventory-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const assets = join(root, "assets");
  const staging = join(root, "staging", "package");
  mkdirSync(assets, { recursive: true });
  mkdirSync(staging, { recursive: true });
  cpSync(new URL("../LICENSE", import.meta.url), join(staging, "LICENSE"));
  for (const [directory, name] of packages) {
    writeFileSync(join(staging, "package.json"), JSON.stringify({ name, version: "1.0.0" }));
    const result = spawnSync("tar", ["-czf", join(assets, `${directory}.tgz`), "package"], {
      cwd: join(root, "staging"),
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
  }
  const sha = "d".repeat(40);
  const entries = verifyInventory(assets, sha, "1.0.0", { create: true });
  assert.equal(entries.length, 3);
  assert.deepEqual(verifyInventory(assets, sha, "1.0.0"), entries);
  writeFileSync(join(assets, "unexpected.txt"), "not a package");
  assert.throws(() => verifyInventory(assets, sha, "1.0.0"), /Unexpected release files/u);
  rmSync(join(assets, "unexpected.txt"));
  writeFileSync(join(assets, "secret-storage.tgz"), "tampered");
  assert.throws(() => verifyInventory(assets, sha, "1.0.0"));
});

test("canonical DID contract remains pinned without the legacy alias", (t) => {
  const root = fixture();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mutate(root, "package.json", (manifest) => {
    delete manifest.dependencies["@midnightntwrk/midnight-did-contract"];
  });
  assert.throws(() => validateManifests(root), /Canonical contract dependency/u);
  mutate(root, "package.json", (manifest) => {
    manifest.dependencies["@midnightntwrk/midnight-did-contract"] = "1.0.0";
    manifest.dependencies["@midnight-ntwrk/contract"] =
      "npm:@midnightntwrk/midnight-did-contract@1.0.0";
  });
  assert.throws(() => validateManifests(root), /Legacy contract alias/u);
});

test("npm publication is manual, stable-only, protected and exact-source", () => {
  const workflow = parse(
    readFileSync(
      new URL("../.github/workflows/release-npm.yml", import.meta.url),
      "utf8",
    ),
  );
  assert.deepEqual(Object.keys(workflow.on), ["workflow_dispatch"]);
  assert.deepEqual(workflow.permissions, { contents: "read" });
  assert.equal(workflow.concurrency["cancel-in-progress"], false);
  assert.deepEqual(workflow.jobs.prepare.permissions, { contents: "read" });
  assert.deepEqual(workflow.jobs.prepare.needs, "validate-dispatch");
  assert.equal(workflow.jobs.prepare.environment, undefined);
  assert.equal(workflow.jobs.publish.environment, "npm-release");
  assert.deepEqual(workflow.jobs.publish.permissions, {
    contents: "read",
    actions: "read",
    "id-token": "write",
  });
  const prepareSteps = workflow.jobs.prepare.steps;
  const publishSteps = workflow.jobs.publish.steps;
  const validation = prepareSteps.findIndex((step) => step.name === "Run release validation");
  assert.ok(validation > 0);
  assert.match(prepareSteps[validation].run, /\.\/run\.sh --light --strict[\s\S]*npm run check:npm-release/u);
  for (const steps of [prepareSteps, publishSteps]) {
    assert.match(steps[0].uses, /@[0-9a-f]{40}$/u);
    assert.equal(steps[0].with.ref, "${{ github.sha }}");
    assert.equal(steps[0].with["persist-credentials"], false);
    assert.ok(steps.some((step) => step.env?.REQUIRE_STABLE_UPSTREAM === "1"));
    assert.ok(steps.some((step) => step.run?.includes("npm --version | grep -Fx 11.21.3")));
    assert.ok(steps.some((step) => step.with?.["node-version"] === "24.23.0"));
  }
  assert.ok(prepareSteps.some((step) => step.run?.includes("npm-release.mjs manifest")));
  assert.equal(workflow.jobs.prepare.outputs["artifact-id"], "${{ steps.upload.outputs.artifact-id }}");
  assert.equal(workflow.jobs.prepare.outputs["artifact-digest"], "${{ steps.upload.outputs.artifact-digest }}");
  assert.ok(publishSteps.some((step) => step.run?.includes("npm-release.mjs verify-artifact")));
  assert.ok(publishSteps.some((step) => step.run?.includes("npm-release.mjs verify-inventory")));
  assert.ok(publishSteps.some((step) => step.run?.includes("--provenance --tag")));
  assert.ok(publishSteps.some((step) => step.run?.includes("verify-published")));
  assert.ok(!JSON.stringify(publishSteps).includes("npm ci"));
  assert.ok(!JSON.stringify(publishSteps).includes("npm install"));
  assert.ok(!JSON.stringify(publishSteps).includes("./run.sh"));
  assert.ok(!JSON.stringify(workflow).includes("NODE_AUTH_TOKEN"));
  assert.ok(!JSON.stringify(workflow).includes("MIDNIGHTCI_NPMJS_TOKEN"));
  const download = publishSteps.find((step) => step.name === "Download exact validated artifact");
  assert.equal(download.with["artifact-ids"], "${{ needs.prepare.outputs.artifact-id }}");
  assert.equal(download.with["merge-multiple"], true);
  assert.equal(download.with["digest-mismatch"], "error");
  const preflight = publishSteps.find((step) => step.name === "Verify package checksums and preflight immutable versions");
  const publish = publishSteps.find((step) => step.name === "Publish packages under a staging tag");
  assert.match(preflight.run, /already exists; stop for provenance and recovery review/u);
  assert.doesNotMatch(publish.run, /continue/u);
  const ci = parse(
    readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
  );
  const ciSteps = ci.jobs.validate.steps;
  assert.ok(ciSteps.some((step) => step.run === "npm run test:npm-release"));
  assert.ok(ciSteps.some((step) => step.run === "npm run check:npm-release"));
  const guard = workflow.jobs["validate-dispatch"].steps[0].run;
  for (const [event, type, ref, allowed] of [
    ["workflow_dispatch", "branch", "refs/heads/main", true],
    ["push", "branch", "refs/heads/main", false],
    ["workflow_dispatch", "tag", "refs/tags/v1.0.0", false],
    ["workflow_dispatch", "branch", "refs/heads/develop", false],
    ["workflow_dispatch", "branch", "refs/heads/main/child", false],
  ]) {
    const result = spawnSync("bash", ["-c", guard], {
      env: { ...process.env, EVENT_NAME: event, REF_TYPE: type, REF: ref },
      encoding: "utf8",
    });
    assert.equal(result.status === 0, allowed, `${event}:${type}:${ref}`);
  }
});
