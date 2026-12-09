/** Defines service/layout/migration navigation and grouped authoring examples while retaining the native public APIs. */
import type { ApiPackage } from "./documentation-catalog.js";

export const serviceGuideGroup = {
  directory: "docs/build/services",
  title: "Services",
  icon: "Boxes",
  pages: [
    "index",
    "define",
    "context-values",
    "errors",
    "runtime-handle",
    "effect",
    "naming-and-discovery",
  ],
} as const;

/** Services pages still under `docs/modules/service`, listed at the end of the Services sidebar
 * group until their own tasks move them: the migration to Upgrade. */
export const serviceInterimGroup = {
  directory: "docs/modules/service",
  title: "Services",
  icon: "Boxes",
  pages: ["migration"],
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
    path: "docs/build/services/errors",
    api: ["functions"],
    examples: ["examples/commerce/src/services/orders/errors/order-not-found.error.ts"],
  },
  {
    path: "docs/build/services/runtime-handle",
    api: ["app", "functions"],
    examples: [
      "examples/commerce/scripts/seed.ts",
      "examples/commerce/src/routes/middleware/order-auth.middleware.ts",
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
