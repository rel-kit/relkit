/** Orders HTTP learning topics and source-backed links for generated navigation and related content. */
import type { ApiPackage } from "./documentation-catalog.js";

export const httpGuideGroup = {
  directory: "docs/build/routes",
  title: "Routes",
  icon: "Globe",
  pages: [
    "index",
    "define",
    "file-conventions",
    "requests",
    "responses",
    "set-status-and-headers",
    "middleware",
    "rate-limits",
    "uploads",
    "streaming",
    "raw-handlers",
    "openapi",
  ],
} as const;

export const httpGuideRelations = [
  {
    path: "docs/build/routes/index",
    api: ["routes", "services"],
    examples: ["templates/default/v1/api/src/routes/echo/route.ts"],
  },
  {
    path: "docs/build/routes/define",
    api: ["routes", "services"],
    examples: ["examples/commerce/src/routes/orders/route.ts"],
  },
  {
    path: "docs/build/routes/file-conventions",
    api: ["routes"],
    examples: ["examples/commerce/src/routes/orders/[orderId]/route.ts"],
  },
  {
    path: "docs/build/routes/requests",
    api: ["routes", "schema"],
    examples: ["examples/commerce/src/routes/orders/route.ts"],
  },
  {
    path: "docs/build/routes/uploads",
    api: ["routes", "schema", "buckets"],
    examples: ["examples/commerce/src/routes/uploads/route.ts"],
  },
  {
    path: "docs/build/routes/middleware",
    api: ["routes"],
    examples: ["examples/commerce/src/routes/middleware/order-auth.middleware.ts"],
  },
  {
    path: "docs/build/routes/rate-limits",
    api: ["routes", "cache"],
    examples: [
      "examples/commerce/src/routes/orders/route.ts",
      "examples/commerce/src/services/orders/cache/rate-limits.cache.ts",
    ],
  },
  {
    path: "docs/build/routes/responses",
    api: ["routes", "functions"],
    examples: ["examples/commerce/src/routes/orders/route.ts"],
  },
  {
    path: "docs/build/routes/set-status-and-headers",
    api: ["routes", "functions"],
    examples: ["examples/commerce/src/routes/orders/route.ts"],
  },
  {
    path: "docs/build/routes/streaming",
    api: ["routes", "functions", "client"],
    examples: [
      "examples/commerce/src/services/orders/functions/stream-order-report.function.ts",
      "apps/docs/examples/frontend/report.tsx",
    ],
  },
  {
    path: "docs/build/routes/raw-handlers",
    api: ["routes"],
    examples: ["examples/commerce/src/routes/orders/export/route.ts"],
  },
  {
    path: "docs/build/routes/openapi",
    api: ["routes"],
    examples: ["examples/commerce/src/routes/orders/[orderId]/route.ts"],
  },
] satisfies readonly {
  path: string;
  api: readonly ApiPackage[];
  examples: readonly string[];
}[];
