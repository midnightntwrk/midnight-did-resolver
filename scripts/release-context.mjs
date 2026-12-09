// This file is part of midnightntwrk/midnight-did-resolver.
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const repository = "midnightntwrk/midnight-did-resolver";
export const workflow = `${repository}/.github/workflows/release-docker.yml`;
export const manifests = [
  "package.json",
  "did-resolver-service/package.json",
  "did-manager-service/package.json",
  "secret-storage/package.json",
];
const stable = "(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)";
const stableVersion = new RegExp(`^${stable}$`);
const rcVersion = new RegExp(`^${stable}-rc\\.[1-9][0-9]*$`);
const requireThat = (condition, message) => assert.ok(condition, message);

export function resolveContext(env, versions) {
  requireThat(env.GITHUB_EVENT_NAME === "workflow_dispatch", "Manual dispatch required");
  requireThat(env.GITHUB_REF_TYPE === "branch", "Branch ref required");
  const channel = env.INPUT_CHANNEL;
  const ref = env.GITHUB_REF;
  requireThat(
    (channel === "rc" && ["refs/heads/develop", "refs/heads/main"].includes(ref)) ||
      (channel === "release" && ref === "refs/heads/main"),
    "Unsupported channel/source ref",
  );
  const version = env.INPUT_VERSION;
  requireThat(typeof version === "string" && (channel === "rc" ? rcVersion : stableVersion).test(version),
    "Version must match channel: X.Y.Z-rc.N (positive N, no leading zeros) or X.Y.Z");
  // RegExp $ may match before a trailing newline; never normalize dispatch inputs.
  requireThat(!/\s/.test(version), "Version must not contain whitespace");
  requireThat(version.length <= 128, "Image version tag exceeds the registry limit of 128 characters");
  const base = version.split("-")[0];
  requireThat(versions.length === manifests.length && versions.every((value) => value === base),
    "Root, resolver, manager and secret-storage must match the dispatched base version");
  requireThat(env.GITHUB_REPOSITORY === repository, "Unexpected repository");
  const source_sha = env.GITHUB_SHA;
  requireThat(typeof source_sha === "string" && /^[0-9a-f]{40}$/.test(source_sha) && source_sha.length === 40,
    "Full dispatched source SHA required");
  const workflow_ref = `${workflow}@${ref}`;
  requireThat(env.GITHUB_WORKFLOW_REF === workflow_ref, "Unexpected workflow identity");
  requireThat(env.GITHUB_WORKFLOW_SHA === source_sha, "Workflow/source SHA mismatch");
  const platforms = env.INPUT_PLATFORMS || "linux/amd64,linux/arm64";
  requireThat(/^linux\/(amd64|arm64)(,linux\/(amd64|arm64))*$/.test(platforms) && !/\s/.test(platforms),
    "Unsupported build platforms");
  if (channel === "release") {
    requireThat(new Set(platforms.split(",")).size === 2 &&
      platforms.includes("linux/amd64") && platforms.includes("linux/arm64"),
    "Stable publication requires both linux/amd64 and linux/arm64");
  }
  const image = (service) => `ghcr.io/midnightntwrk/midnight-did-${service}-service:${version}`;
  // Build stable candidates without exposing either final tag before both
  // services pass signature, attestation, vulnerability and runtime checks.
  const stage = `stage-${source_sha.slice(0, 12)}-${createHash("sha256").update(version).digest("hex").slice(0, 12)}`;
  const buildImage = (service) => image(service).replace(/:[^:]+$/, `:${stage}`);
  return {
    channel, version, base, ref, source_sha, platforms,
    identity: `https://github.com/${workflow_ref}`,
    issuer: "https://token.actions.githubusercontent.com",
    resolver_image: image("resolver"), manager_image: image("manager"),
    resolver_build_image: buildImage("resolver"), manager_build_image: buildImage("manager"),
    resolver_tags: buildImage("resolver"), manager_tags: buildImage("manager"),
  };
}

export function checkBoundary(context, serialized) {
  assert.deepStrictEqual(JSON.parse(serialized), context, "Publication metadata differs from dispatched context");
}

export function validateDigests(env) {
  for (const key of ["RESOLVER_DIGEST", "MANAGER_DIGEST"]) {
    requireThat(typeof env[key] === "string" && /^sha256:[0-9a-f]{64}$/.test(env[key]) && env[key].length === 71,
      `Invalid ${key}`);
  }
}

const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" });
const reference = (context, service, digest) => `${context[`${service}_build_image`]}@${digest}`;

function inspectDigest(image) {
  const result = docker("buildx", "imagetools", "inspect", image);
  const digest = result.match(/^Digest:\s+(sha256:[0-9a-f]{64})\s*$/m)?.[1];
  requireThat(Boolean(digest), `Missing index digest for ${image}`);
  return digest;
}

function requireVacantTags(context) {
  for (const service of ["resolver", "manager"]) {
    const image = context[`${service}_image`];
    const result = spawnSync("docker", ["buildx", "imagetools", "inspect", image], { encoding: "utf8" });
    requireThat(result.error === undefined, `Cannot check existing ${image}: ${result.error?.message}`);
    if (result.status === 0) throw new Error(`Version tag already exists: ${image}`);
    requireThat(/not found/i.test(`${result.stdout}\n${result.stderr}`),
      `Cannot prove version tag is vacant: ${image}: ${result.stderr}`);
  }
}

function verifyAttestations(context, env) {
  for (const service of ["resolver", "manager"]) {
    const image = reference(context, service, env[`${service.toUpperCase()}_DIGEST`]);
    const index = JSON.parse(docker("buildx", "imagetools", "inspect", "--raw", image));
    for (const platform of context.platforms.split(",")) {
      const [os, architecture] = platform.split("/");
      const manifest = index.manifests?.find((item) => item.platform?.os === os && item.platform?.architecture === architecture);
      requireThat(Boolean(manifest), `${image} is missing ${platform}`);
      const attestation = index.manifests?.find((item) =>
        item.annotations?.["vnd.docker.reference.type"] === "attestation-manifest" &&
        item.annotations?.["vnd.docker.reference.digest"] === manifest.digest);
      requireThat(Boolean(attestation), `${image} is missing ${platform} attestations`);
      const repositoryImage = context[`${service}_build_image`].replace(/:[^:]+$/, "");
      const document = JSON.parse(docker("buildx", "imagetools", "inspect", "--raw", `${repositoryImage}@${attestation.digest}`));
      const types = new Set(document.layers?.map((layer) => layer.annotations?.["in-toto.io/predicate-type"]));
      for (const predicate of ["https://spdx.dev/Document", "https://slsa.dev/provenance/v1"]) {
        requireThat(types.has(predicate), `${image} is missing ${predicate} for ${platform}`);
      }
      console.log(`${service} ${platform}: SPDX SBOM and SLSA provenance present`);
    }
  }
}

function publishValidated(context, env) {
  requireVacantTags(context);
  for (const service of ["resolver", "manager"]) {
    const digest = env[`${service.toUpperCase()}_DIGEST`];
    const image = context[`${service}_image`];
    docker("buildx", "imagetools", "create", "--tag", image, reference(context, service, digest));
    requireThat(inspectDigest(image) === digest, `Published ${image} digest differs from approved candidate`);
  }
  // Move floating tags only after both exact-version tags have been verified.
  if (context.channel === "release") {
    for (const service of ["resolver", "manager"]) {
      const digest = env[`${service.toUpperCase()}_DIGEST`];
      const image = context[`${service}_image`].replace(/:[^:]+$/, ":latest");
      docker("buildx", "imagetools", "create", "--tag", image, reference(context, service, digest));
      requireThat(inspectDigest(image) === digest, `Published ${image} digest differs from approved candidate`);
    }
  }
}

export function run(command, env = process.env) {
  requireThat(["resolve", "boundary", "preflight", "sign", "verify", "attest", "publish", "summary"].includes(command), "Unknown release command");
  const versions = manifests.map((path) => JSON.parse(readFileSync(path, "utf8")).version);
  const context = resolveContext(env, versions);
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  requireThat(git("rev-parse", "HEAD") === context.source_sha, "Checkout is not the dispatched source SHA");
  // OCI labels/output operations must not mutate the source used for either build.
  requireThat(git("status", "--porcelain", "--untracked-files=no") === "", "Tracked source differs from dispatched commit");
  if (command !== "resolve") checkBoundary(context, env.RELEASE_CONTEXT);
  if (["resolve", "boundary"].includes(command)) {
    requireThat(Boolean(env.GITHUB_OUTPUT), "GITHUB_OUTPUT required");
    for (const [key, value] of Object.entries({ ...context, context: JSON.stringify(context) })) {
      appendFileSync(env.GITHUB_OUTPUT, `${key}<<RELEASE_OUTPUT\n${value}\nRELEASE_OUTPUT\n`);
    }
  } else if (command === "preflight") {
    requireVacantTags(context);
  } else {
    validateDigests(env);
    if (command === "attest") verifyAttestations(context, env);
    if (command === "publish") publishValidated(context, env);
    for (const service of ["resolver", "manager"]) {
      const digest = env[`${service.toUpperCase()}_DIGEST`];
      const image = reference(context, service, digest);
      if (command === "sign") {
        execFileSync("cosign", ["sign", "--yes", image], { stdio: "inherit" });
      } else if (command === "verify") {
        execFileSync("cosign", ["verify", image,
          "--certificate-identity", context.identity,
          "--certificate-oidc-issuer", context.issuer,
          "--certificate-github-workflow-sha", context.source_sha,
          "--certificate-github-workflow-trigger", "workflow_dispatch"], { stdio: "inherit" });
      } else {
        if (command === "summary") console.log(`${service}=${context[`${service}_image`]}@${digest}`);
      }
    }
    if (command === "summary") {
      const summary = `## Docker publication\n\nSource: ${context.ref} @ ${context.source_sha}\n\nChannel: ${context.channel}; version: ${context.version}; platforms: ${context.platforms}\n\n` +
        `Resolver: ${context.resolver_image}@${env.RESOLVER_DIGEST}\n\nManager: ${context.manager_image}@${env.MANAGER_DIGEST}\n\nCertificate identity: ${context.identity}\n`;
      requireThat(Boolean(env.GITHUB_STEP_SUMMARY), "GITHUB_STEP_SUMMARY required");
      appendFileSync(env.GITHUB_STEP_SUMMARY, summary);
    }
  }
  return context;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { run(process.argv[2]); } catch (error) {
    console.error(`Release validation failed: ${error.message}`);
    process.exitCode = 1;
  }
}
