import { assertRuntimeIntegrationPlanVersion } from "relkit/contracts";

/**
 * Checks the generated runtime-integration plan's version and graph identity before copying it.
 * @param graphHash - Accepted compiled graph identity.
 * @param runtimeIntegrationsSource - Compiler-produced versioned integration bytes.
 * @returns Nothing when the plan belongs to the compiled graph.
 * @throws TypeError when the plan is from another graph; the version check throws its own error.
 */
export function assertRuntimeIntegrationPlan(
  graphHash: string,
  runtimeIntegrationsSource: string,
): void {
  const runtimeIntegrations: unknown = JSON.parse(runtimeIntegrationsSource);
  assertRuntimeIntegrationPlanVersion(runtimeIntegrations);
  if (runtimeIntegrations.graphHash !== graphHash)
    throw new TypeError("Runtime-integration plan does not match the compiled graph.");
}
