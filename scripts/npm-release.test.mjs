// This file is part of midnightntwrk/midnight-did-resolver.
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parse } from "yaml";

import { packages, upstreamPackages, validateManifests } from "./npm-release.mjs";

const sourceRoot = new URL("../", import.meta.url);

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "resolver-npm-release-"));
  cpSync(
    new URL("../package.json", import.meta.url),
    join(root, "package.json"),
  );
  for (const [directory] of packages) {
    cpSync(
      new URL(`../${directory}/package.json`, import.meta.url),
      join(root, directory, "package.json"),
      { recursive: true },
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
  assert.equal(workflow.jobs.publish.environment, "npm-release");
  assert.deepEqual(workflow.jobs.publish.permissions, {
    contents: "read",
    "id-token": "write",
  });
  const steps = workflow.jobs.publish.steps;
  const validation = steps.findIndex((step) => step.name === "Run release validation");
  assert.ok(validation > 0);
  assert.match(steps[validation].run, /\.\/run\.sh --light --strict[\s\S]*npm run check:npm-release/u);
  assert.match(steps[0].uses, /@[0-9a-f]{40}$/u);
  assert.equal(steps[0].with.ref, "${{ github.sha }}");
  assert.equal(steps[0].with["persist-credentials"], false);
  assert.ok(steps.some((step) => step.env?.REQUIRE_STABLE_UPSTREAM === "1"));
  assert.ok(steps.some((step) => step.run?.includes("--provenance --tag")));
  assert.ok(steps.some((step) => step.run?.includes("verify-published")));
  assert.ok(steps.some((step) => step.run?.includes("npm@11.21.0")));
  assert.ok(!JSON.stringify(workflow).includes("NODE_AUTH_TOKEN"));
  assert.ok(!JSON.stringify(workflow).includes("MIDNIGHTCI_NPMJS_TOKEN"));
  assert.ok(steps.some((step) => step.run?.includes("Unexpected package in release assets")));
  const preflight = steps.find((step) => step.name === "Preflight all immutable package versions");
  const publish = steps.find((step) => step.name === "Publish packages under a staging tag");
  assert.match(preflight.run, /already exists; stop for provenance and recovery review/u);
  assert.doesNotMatch(publish.run, /continue/u);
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
