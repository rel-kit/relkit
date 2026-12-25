/** Declares portable feature dependency metadata and selected SDK owners used by creation and add manifest producers. */

import { buildCatalogDependency, buildCatalogProvider } from "./build-catalog.js";
import type { ScaffoldDependency, ScaffoldDependencyName } from "./scaffold-catalog.types.js";
export type {
  DependencySection,
  ScaffoldDependency,
  ScaffoldDependencyName,
} from "./scaffold-catalog.types.js";
export { bundledIntegration, bundledIntegrations } from "./integration-catalog.js";

/** Versions copied into generated projects from each package's own release metadata. */
export const SCAFFOLD_DEPENDENCIES = Object.freeze({
  "@relkit/better-auth": {
    version: buildCatalogProvider("@relkit/better-auth"),
    section: "dependencies",
  },
  "@relkit/inspector": {
    version: buildCatalogProvider("@relkit/inspector"),
    section: "devDependencies",
  },
  "@relkit/inngest": { version: buildCatalogProvider("@relkit/inngest"), section: "dependencies" },
  "@relkit/langchain": {
    version: buildCatalogProvider("@relkit/langchain"),
    section: "dependencies",
  },
  "@relkit/postgres": {
    version: buildCatalogProvider("@relkit/postgres"),
    section: "dependencies",
  },
  "@relkit/mysql": { version: buildCatalogProvider("@relkit/mysql"), section: "dependencies" },
  "@relkit/mongodb": {
    version: buildCatalogProvider("@relkit/mongodb"),
    section: "dependencies",
  },
  "@relkit/ai-sdk": { version: buildCatalogProvider("@relkit/ai-sdk"), section: "dependencies" },
  "@relkit/redis": { version: buildCatalogProvider("@relkit/redis"), section: "dependencies" },
  "@relkit/s3": { version: buildCatalogProvider("@relkit/s3"), section: "dependencies" },
  "@relkit/resend": { version: buildCatalogProvider("@relkit/resend"), section: "dependencies" },
  "@relkit/usesend": { version: buildCatalogProvider("@relkit/usesend"), section: "dependencies" },
  "@relkit/ses": { version: buildCatalogProvider("@relkit/ses"), section: "dependencies" },
  "@relkit/fcm": { version: buildCatalogProvider("@relkit/fcm"), section: "dependencies" },
  "@relkit/onesignal": {
    version: buildCatalogProvider("@relkit/onesignal"),
    section: "dependencies",
  },
  "@relkit/trigger": { version: buildCatalogProvider("@relkit/trigger"), section: "dependencies" },
  "better-auth": { version: buildCatalogDependency("better-auth"), section: "dependencies" },
  langchain: { version: buildCatalogDependency("langchain"), section: "dependencies" },
  "@langchain/core": {
    version: buildCatalogDependency("@langchain/core"),
    section: "dependencies",
  },
  "@langchain/langgraph": {
    version: buildCatalogDependency("@langchain/langgraph"),
    section: "dependencies",
  },
  langsmith: { version: buildCatalogDependency("langsmith"), section: "dependencies" },
} satisfies Readonly<Record<string, ScaffoldDependency>>);

/**
 * Selects one supported dependency from the release's portable scaffold catalog.
 * @param name - Intentional dependency name supported by the scaffold planner.
 * @returns Its concrete version and manifest section.
 */
export function scaffoldDependency(name: ScaffoldDependencyName): ScaffoldDependency {
  return SCAFFOLD_DEPENDENCIES[name];
}
