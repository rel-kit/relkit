/** Renders native task and job source from declaration-only scaffold facts. */

import { idLine } from "./domain-artifact.js";
import { connectionLine } from "./render-resource-sources.js";
import type { DomainArtifact } from "./domain-planning.js";

/**
 * Renders task Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param version - Task version included in the generated descriptor.
 * @param execution - Task execution guarantee required by the job provider.
 * @returns Task descriptor source with its version, execution guarantee and schemas.
 */
export function taskSource(
  artifact: DomainArtifact,
  version: string,
  execution: "durable" | "retryable",
): string {
  return `import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";
export const ${artifact.binding} = defineTask({${idLine(artifact)}
  version: "${version}",
  execution: "${execution}",
  input: s.object({ value: s.string() }),
  output: s.object({ accepted: s.literal(true) }),
  handler: async ({ value }, context) => {
    context.log.info("${artifact.name.fileStem} task", { value });
    return { accepted: true as const };
  },
});
`;
}
/**
 * Renders task Job Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param task - The name of the task the job runs (design D10).
 * @param profile - Selected provider profile.
 * @returns Task-targeted job descriptor source with optional provider and domain-specific name.
 */
export function taskJobSource(artifact: DomainArtifact, task: string, profile?: string): string {
  // A job's name is its word (design D21); the service is already in its ID.
  const name = artifact.name.identifier;
  return `import { defineJob } from "relkit/jobs";
export const ${artifact.binding} = defineJob({${idLine(artifact)}
  name: "${name}",
  task: "${task}",${connectionLine(profile)}
});
`;
}
