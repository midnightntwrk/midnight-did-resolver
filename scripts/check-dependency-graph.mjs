#!/usr/bin/env node
// This file is part of midnightntwrk/midnight-did-resolver.
// SPDX-License-Identifier: Apache-2.0
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));

export function validateGraph({ status, report, manifest, lock, rootPath }) {
  const problems = report.problems ?? [];
  if (status === 0 && problems.length === 0 && report.error === undefined) {
    return "Complete npm dependency graph is valid";
  }

  const expectedVersion = "6.4.6";
  const expectedProblem = `invalid: vite@${expectedVersion} ${join(rootPath, "node_modules/vitepress/node_modules/vite")}`;
  const permitted =
    status === 1 &&
    report.error?.code === "ELSPROBLEMS" &&
    problems.length === 1 &&
    problems[0] === expectedProblem &&
    manifest.overrides?.["vitepress@1.6.4"]?.vite === expectedVersion &&
    lock.packages?.["node_modules/vitepress"]?.version === "1.6.4" &&
    lock.packages?.["node_modules/vitepress/node_modules/vite"]?.version === expectedVersion;
  if (!permitted) {
    throw new Error(`Unexpected npm dependency graph problem: ${JSON.stringify(problems)}`);
  }
  return `Accepted only the reviewed VitePress 1.6.4 -> Vite ${expectedVersion} override edge`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = spawnSync("npm", ["ls", "--all", "--json"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  const report = JSON.parse(result.stdout);
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  console.log(validateGraph({ status: result.status, report, manifest, lock, rootPath: root }));
}
