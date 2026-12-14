/** Concepts: the pages that explain RelKit's model, in reading order, and their source relations. */
import { group, relation } from "./guide-catalog-helpers.js";

export const conceptsGuideGroup = group("docs/concepts", "Concepts", [
  "index",
  "application",
  "functions",
  "schemas",
  "errors",
  "context",
  "runtime-handle",
  "environment",
  "services-and-domains",
  "providers-integrations-adapters",
  "generated-files",
]);

export const conceptsGuideRelations = [
  relation(
    "docs/concepts/index",
    ["app", "functions", "schema"],
    ["templates/default/v1/api/relkit.config.ts"],
  ),
  relation("docs/concepts/application", ["app"], ["templates/default/v1/minimal/relkit.config.ts"]),
  relation(
    "docs/concepts/functions",
    ["functions"],
    ["templates/default/v1/api/src/services/orders/functions/create-order.function.ts"],
  ),
  relation("docs/concepts/schemas", ["schema"], ["examples/commerce/src/platform/schemas.ts"]),
  relation(
    "docs/concepts/errors",
    ["functions"],
    ["examples/commerce/src/services/orders/errors/order-not-found.error.ts"],
  ),
  relation(
    "docs/concepts/context",
    ["functions"],
    ["apps/docs/examples/names/orders/functions/create-order.function.ts"],
  ),
  relation("docs/concepts/runtime-handle", ["functions"], []),
  relation(
    "docs/concepts/environment",
    ["config"],
    ["templates/default/v1/api/src/platform/env.ts"],
  ),
  relation(
    "docs/concepts/services-and-domains",
    ["services", "functions", "events", "tools", "agents"],
    [
      "examples/commerce/src/services/orders/functions/create-order.function.ts",
      "apps/docs/examples/events/order-confirmation.function.ts",
    ],
  ),
  relation("docs/concepts/providers-integrations-adapters", ["provider"], []),
  relation(
    "docs/concepts/generated-files",
    ["app", "cli-api"],
    [
      "templates/default/v1/minimal/src/services/hello/functions/hello.function.ts",
      "templates/default/v1/minimal/src/routes/hello/route.ts",
    ],
  ),
];
