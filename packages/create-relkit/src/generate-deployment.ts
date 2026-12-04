/** Composes explicit deployment source and manifest patches through captured generator services; public creation certification stays unchanged. */

import { join } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { customizeDeploymentManifestEffect } from "./generate-deployment-manifest.js";
import { replaceOnceEffect } from "./generate-files-utilities.js";
import type { CreateOptions } from "./options.js";

/**
 * Applies only explicit deployment flags, retaining concrete template dependency versions.
 * @param root - Absolute project or owned resource root.
 * @param options - Explicit options retaining existing defaults.
 * @returns Completion after generated deployment source and manifest fields match explicit flags.
 */
export const customizeDeploymentEffect = Effect.fn("ProjectFiles.customizeDeployment")(
  function* (root: string, options: CreateOptions) {
    const configPath = join(root, "relkit.config.ts");
    const imports = [
      ...(options.cloud === "aws" ? ['import "@relkit/aws";'] : []),
      ...(options.deploy === "pulumi" ? ['import "@relkit/pulumi";'] : []),
    ].join("\n");
    yield* replaceOnceEffect(configPath, "// relkit:create:deployment-imports", imports);
    yield* replaceOnceEffect(
      configPath,
      "  // relkit:create:deployment",
      options.cloud === "aws" && options.deploy === "pulumi"
        ? '  deployment: { engine: "pulumi", host: "aws" },'
        : "",
    );

    yield* customizeDeploymentManifestEffect(root, options);
  },
  (effect) => observeExecution("generator", "generation.deployment", effect),
);
