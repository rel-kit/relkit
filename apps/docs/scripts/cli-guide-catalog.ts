/** Connects CLI workflows, command explanations, and programmatic tooling to maintained sources. */
import { group, relation } from "./guide-catalog-helpers.js";

export const cliGuideGroup = group("docs/modules/cli", "CLI", "Terminal", [
  "index",
  "add-artifacts",
  "check",
  "automation",
]);

export const cliGuideRelations = [
  relation("docs/modules/cli/index", ["app"], []),
  relation(
    "docs/modules/cli/add-artifacts",
    ["services", "functions", "routes"],
    ["templates/default/v1/api/src/services/orders/service.ts"],
  ),
  relation("docs/modules/cli/check", ["app"], ["packages/cli/src/commands/check-evaluation.ts"]),
  relation(
    "docs/modules/cli/automation",
    ["cli-api", "create-relkit"],
    ["apps/docs/examples/public-api/tooling.ts"],
  ),
] as const;
