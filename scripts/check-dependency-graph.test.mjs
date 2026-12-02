// This file is part of midnightntwrk/midnight-did-resolver.
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";

import { validateGraph } from "./check-dependency-graph.mjs";

const rootPath = "/tmp/resolver-dependency-graph-test";
const expectedProblem = `invalid: vite@6.4.6 ${join(rootPath, "node_modules/vitepress/node_modules/vite")}`;
const manifest = { overrides: { "vitepress@1.6.4": { vite: "6.4.6" } } };
const lock = {
  packages: {
    "node_modules/vitepress": { version: "1.6.4" },
    "node_modules/vitepress/node_modules/vite": { version: "6.4.6" },
  },
};
const expectedReport = {
  problems: [expectedProblem],
  error: { code: "ELSPROBLEMS" },
};

test("accepts a completely valid npm dependency graph", () => {
  assert.match(validateGraph({
    status: 0, report: {}, manifest, lock, rootPath,
  }), /Complete npm dependency graph/u);
});

test("accepts only the exact reviewed VitePress override edge", () => {
  assert.match(validateGraph({
    status: 1, report: expectedReport, manifest, lock, rootPath,
  }), /Accepted only/u);
});

test("rejects unrelated or altered npm graph failures", () => {
  const inputs = [
    { report: { ...expectedReport, problems: [expectedProblem, "missing: other@1.0.0"] } },
    { report: { ...expectedReport, problems: [expectedProblem.replace("6.4.6", "6.4.5")] } },
    { status: 2 },
    { manifest: { overrides: {} } },
    { lock: { packages: {} } },
  ];
  for (const change of inputs) {
    assert.throws(() => validateGraph({
      status: 1, report: expectedReport, manifest, lock, rootPath, ...change,
    }), /Unexpected npm dependency graph problem/u);
  }
});
