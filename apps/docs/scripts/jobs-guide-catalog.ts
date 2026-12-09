/** Defines job guide ordering and grouped task/job/provider evidence relations; catalog construction schedules no work. */
import type { ApiPackage } from "./documentation-catalog.js";

export const jobsGuideGroup = {
  directory: "docs/build/jobs",
  title: "Jobs",
  icon: "ListTodo",
  pages: [
    "index",
    "define",
    "schedule",
    "retry",
    "clients",
    "production",
    "testing",
    "troubleshooting",
  ],
} as const;

/** Jobs pages still under `docs/modules/jobs`, listed at the end of the Jobs sidebar group until
 * their own tasks move them: the quickstart becomes a guide, the providers integration pages. */
export const jobsInterimGroup = {
  directory: "docs/modules/jobs",
  title: "Jobs",
  icon: "ListTodo",
  pages: ["quickstart", "providers"],
} as const;

export const jobsGuideRelations = [
  {
    path: "docs/build/jobs/index",
    api: [
      "jobs",
      "services",
      "client",
      "integrations/postgres",
      "integrations/inngest",
      "integrations/trigger",
    ],
    examples: [
      "examples/commerce/src/services/orders/tasks/export-orders.task.ts",
      "examples/commerce/src/services/orders/jobs/export-orders.job.ts",
      "examples/commerce/relkit.config.ts",
      "templates/default/v1/tasks/relkit.config.ts",
    ],
  },
  {
    path: "docs/modules/jobs/quickstart",
    api: ["app", "jobs", "schema", "client"],
    examples: [
      "examples/commerce/src/services/orders/tasks/export-orders.task.ts",
      "examples/commerce/src/services/orders/jobs/export-orders.job.ts",
      "examples/commerce/src/routes/orders/export/route.ts",
    ],
  },
  {
    path: "docs/build/jobs/define",
    api: ["jobs", "schema"],
    examples: [
      "examples/commerce/src/services/orders/tasks/export-orders.task.ts",
      "examples/commerce/src/services/orders/jobs/export-orders.job.ts",
    ],
  },
  {
    path: "docs/build/jobs/schedule",
    api: ["jobs", "integrations/inngest"],
    examples: [
      "examples/commerce/src/services/orders/jobs/cleanup-orders.job.ts",
      "packages/relkit/tests/jobs/schedule-reconciliation.test.ts",
    ],
  },
  {
    path: "docs/build/jobs/retry",
    api: ["jobs", "testing"],
    examples: [
      "examples/commerce/src/services/orders/tasks/export-orders.task.ts",
      "apps/docs/examples/jobs/charge-order.job.ts",
      "apps/docs/examples/postgres/charge-order.job.ts",
    ],
  },
  {
    path: "docs/build/jobs/clients",
    api: ["jobs", "client"],
    examples: [
      "apps/docs/examples/frontend/export-orders.tsx",
      "apps/docs/examples/jobs/watch-run.ts",
    ],
  },
  {
    path: "docs/build/jobs/testing",
    api: ["jobs", "testing"],
    examples: [
      "templates/default/v1/tasks/tests/unit/export-orders.task.test.ts",
      "apps/docs/examples/jobs/queue-receipt.function.test.ts",
    ],
  },
  {
    path: "docs/build/jobs/production",
    api: ["jobs", "integrations/postgres"],
    examples: ["apps/docs/examples/jobs/send-receipt.migration.test.ts"],
  },
  {
    path: "docs/build/jobs/troubleshooting",
    api: ["jobs"],
    examples: ["examples/commerce/relkit.config.ts"],
  },
] satisfies readonly {
  path: string;
  api: readonly ApiPackage[];
  examples: readonly string[];
}[];
