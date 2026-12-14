/** Renders callable, event and job source fragments from normalized domain planning inputs without performing filesystem mutations. */

import { nameOfStoredId } from "relkit/contracts";
import { idLine } from "./domain-artifact.js";
import { connectionLine } from "./render-resource-sources.js";
import type { DomainArtifact } from "./domain-planning.js";
/**
 * Renders function Source as source text without executing user modules. The error and the event
 * are named, not imported (design D10, D11): `errors` and `dependencies` list their names, the
 * handler fails with `context.fail` and publishes through `context.events.<service>.<word>`.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param relationships - Rendered descriptor relationship fields included in the function.
 * @returns Function descriptor source with schemas, a handler and optional artifact relationships.
 */
export function functionSource(
  artifact: DomainArtifact,
  relationships: { readonly error?: DomainArtifact; readonly event?: DomainArtifact } = {},
): string {
  const error =
    relationships.error === undefined ? undefined : nameOfStoredId(relationships.error.id);
  const event =
    relationships.event === undefined ? undefined : nameOfStoredId(relationships.event.id);
  return `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const ${artifact.binding} = defineFunction({${idLine(artifact)}
  input: s.object({ value: s.string().default("example") }),
  output: s.object({ value: s.string() }),${error ? `\n  errors: ["${error}"],` : ""}${event ? `\n  dependencies: { events: ["${event}"] },` : ""}
  handler: async ({ value }, context) => {${error ? `\n    if (value === "error") return context.fail("${error}", { message: "Example failure" });` : ""}${event ? `\n    await context.events.${event}.publish({ value });` : ""}
    return { value };
  },
});
`;
}
/**
 * Renders error Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @returns Typed error descriptor source for the normalized artifact identity.
 */
export function errorSource(artifact: DomainArtifact): string {
  return `import { defineError } from "relkit/functions";
import { s } from "relkit/schema";
export const ${artifact.binding} = defineError({${idLine(artifact)}
  data: s.object({ message: s.string() }),
  message: ({ message }) => message,
  retry: "never",
});
`;
}
/**
 * Renders event Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param profile - Selected provider profile.
 * @returns Event descriptor source with its schema and optional provider profile.
 */
export function eventSource(artifact: DomainArtifact, profile?: string): string {
  return `import { defineEvent } from "relkit/events";
import { s } from "relkit/schema";
export const ${artifact.binding} = defineEvent({${idLine(artifact)}
  version: 1,
  input: s.object({ value: s.string() }),${connectionLine(profile)}
});
declare global {
  namespace Relkit {
    interface EventRegistry {
      readonly "${artifact.id}": typeof ${artifact.binding};
    }
  }
}
`;
}
/**
 * Renders event Function Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param eventName - The name of the subscribed event (design D10).
 * @param delivery - Requested event delivery guarantee.
 * @param profile - Selected provider profile.
 * @returns Event-function descriptor source targeting the declared event and delivery guarantee.
 */
export function eventFunctionSource(
  artifact: DomainArtifact,
  eventName: string,
  delivery: "transient" | "durable",
  profile?: string,
): string {
  return `import { defineEventFunction } from "relkit/events";
export const ${artifact.binding} = defineEventFunction({${idLine(artifact)}
  event: "${eventName}",
  delivery: "${delivery}",${connectionLine(profile)}
  handler: async ({ value }, context) => {
    context.log.info("${artifact.name.fileStem}", { value });
  },
});
`;
}
export { taskSource, taskJobSource } from "./render-job-sources.js";
/**
 * Renders prompt Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param text - Declared prompt text entries.
 * @returns Prompt descriptor source preserving the declared text entries.
 */
export function promptSource(artifact: DomainArtifact, text: readonly string[]): string {
  return `import { definePrompt } from "relkit";\n\nexport const ${artifact.binding} = definePrompt(${JSON.stringify(text.length === 1 ? text[0] : text, null, 2)}${artifact.writeId === undefined ? "" : `, { id: "${artifact.writeId}" }`});\n`;
}
/**
 * Renders constants Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @returns Constants descriptor source with its stable ID and replaceable example value.
 */
export function constantsSource(artifact: DomainArtifact): string {
  return `import { defineConstants } from "relkit";\n\nexport const ${artifact.binding} = defineConstants({ "${artifact.id}": "replace-me" }${artifact.writeId === undefined ? "" : `, { id: "${artifact.writeId}" }`});\n`;
}
