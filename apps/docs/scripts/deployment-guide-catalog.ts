/** Separates application hosting from connected resource and native task deployment. */
import { group, relation } from "./guide-catalog-helpers.js";

export const deploymentGuideGroup = group("docs/modules/deployment", "Deployment", "CloudUpload", [
  "index",
  "docker",
  "runtimes",
]);

export const deploymentGuideRelations = [
  relation(
    "docs/modules/deployment/index",
    ["app", "integrations/postgres"],
    ["examples/commerce/relkit.config.ts"],
  ),
  relation(
    "docs/modules/deployment/docker",
    ["app", "jobs", "events", "integrations/postgres"],
    ["templates/default/v1/tasks/relkit.config.ts"],
  ),
  relation(
    "docs/modules/deployment/runtimes",
    ["app", "testing", "database", "integrations/redis", "integrations/sentry"],
    ["templates/default/v1/api/relkit.config.ts"],
  ),
];
