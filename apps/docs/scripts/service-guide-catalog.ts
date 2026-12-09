/** Defines service/layout/migration navigation and grouped authoring examples while retaining the native public APIs. */
import type { ApiPackage } from "./documentation-catalog.js";

export const serviceGuideGroup = {
  directory: "docs/modules/service",
  title: "Services",
  icon: "Boxes",
  pages: [
    "index",
    "domains",
    "organization",
    "define",
    "context-values",
    "effect",
    "routes",
    "migration",
  ],
} as const;

export const serviceGuideRelations = [
  {
    path: "docs/modules/service/effect",
    api: ["effect", "functions"],
    examples: ["apps/docs/examples/effect/get-order.function.ts"],
  },
  {
    path: "docs/modules/service/migration",
    api: ["services", "functions"],
    examples: ["packages/cli/tests/migration/layout.probe.ts"],
  },
  {
    path: "docs/modules/service/index",
    api: ["services", "functions"],
    examples: ["examples/commerce/src/services/orders/service.ts"],
  },
  {
    path: "docs/modules/service/domains",
    api: ["services", "events"],
    examples: ["apps/docs/examples/events/order-confirmation.function.ts"],
  },
  {
    path: "docs/modules/service/organization",
    api: ["services", "functions", "tools", "agents", "jobs", "events", "cache", "buckets"],
    examples: [
      "examples/commerce/src/services/orders/functions/create-order.function.ts",
      "templates/default/v1/agent/src/services/hello/agents/assistant.agent.ts",
    ],
  },
  {
    path: "docs/modules/service/define",
    api: ["services", "functions"],
    examples: ["examples/commerce/src/services/orders/service.ts"],
  },
  {
    path: "docs/modules/service/routes",
    api: ["services", "routes"],
    examples: ["examples/commerce/src/routes/orders/route.ts"],
  },
] satisfies readonly {
  path: string;
  api: readonly ApiPackage[];
  examples: readonly string[];
}[];
