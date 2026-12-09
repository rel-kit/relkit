/** Defines service/layout/migration navigation and grouped authoring examples while retaining the native public APIs. */
import type { ApiPackage } from "./documentation-catalog.js";

export const serviceGuideGroup = {
  directory: "docs/build/services",
  title: "Services",
  icon: "Boxes",
  pages: ["index", "define", "context-values", "effect", "naming-and-discovery"],
} as const;

/** Services pages still under `docs/modules/service`, listed at the end of the Services sidebar
 * group until their own tasks move them: the concept pages to Concepts, the migration to Upgrade. */
export const serviceInterimGroup = {
  directory: "docs/modules/service",
  title: "Services",
  icon: "Boxes",
  pages: ["domains", "organization", "migration"],
} as const;

export const serviceGuideRelations = [
  {
    path: "docs/build/services/effect",
    api: ["effect", "functions", "testing"],
    examples: [
      "apps/docs/examples/effect/get-order.function.ts",
      "apps/docs/examples/effect/get-order.function.test.ts",
    ],
  },
  {
    path: "docs/modules/service/migration",
    api: ["services", "functions"],
    examples: ["packages/cli/tests/migration/layout.probe.ts"],
  },
  {
    path: "docs/build/services/index",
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
    path: "docs/build/services/define",
    api: ["services", "functions"],
    examples: ["examples/commerce/src/services/orders/service.ts"],
  },
  {
    path: "docs/build/services/naming-and-discovery",
    api: ["services"],
    examples: ["apps/docs/examples/events/order-confirmation.service.ts"],
  },
] satisfies readonly {
  path: string;
  api: readonly ApiPackage[];
  examples: readonly string[];
}[];
