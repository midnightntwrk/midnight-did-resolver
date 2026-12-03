import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);
process.env.MIDNIGHT_DID_ZK_CONFIG_PATH ??= join(
  dirname(require.resolve("@midnightntwrk/midnight-did-contract")),
  "managed",
  "did",
);

export default defineConfig({
  mode: "node",
  test: {
    include: [
      "src/test/integration/resolver.container.test.ts",
      "src/test/integration/resolver.did-flow.test.ts",
    ],
    fileParallelism: false,
    maxWorkers: 1,
    globals: true,
    environment: "node",
    testTimeout: 1000 * 60 * 20,
    hookTimeout: 1000 * 60 * 20,
    reporters: ["default"],
  },
});
