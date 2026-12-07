/** Defines database navigation and its relations to relkit/database examples without acquiring persistence resources. */
import { feature, type ApiPackage } from "./documentation-catalog.js";

export const databaseFeature = feature(
  "database",
  "Database",
  "Organize application data, choose a database service, and customize persistence.",
  "docs/modules/database/index",
  "database",
  [
    ["packages/relkit/src/database/define-database.ts", "defineDatabase"],
    ["packages/relkit/src/database/define-entity.ts", "defineEntity"],
    ["packages/relkit/src/database/sql.ts", "sql"],
  ],
  ["examples/data-model/src/services/database/service.ts"],
);

export const databaseGuideGroup = {
  directory: "docs/modules/database",
  title: "Database",
  icon: "Database",
  pages: [
    "index",
    "local-docker",
    "mysql",
    "mongodb",
    "define",
    "schema",
    "migrations",
    "generated-schemas",
    "queries",
    "models",
    "overrides",
    "transactions",
    "vector-search",
    "filters",
    "read-replicas",
    "views",
    "hooks-and-audit",
    "better-auth",
    "testing",
  ],
} as const;

export const databaseGuideRelations = [
  {
    path: "docs/modules/database/local-docker",
    api: ["database", "config", "app"],
    examples: ["apps/docs/examples/setup/postgresql.ts"],
  },
  {
    path: "docs/modules/database/vector-search",
    api: ["database", "functions"],
    examples: ["apps/docs/examples/setup/vector-search.ts"],
  },
  {
    path: "docs/modules/database/filters",
    api: ["database"],
    examples: [],
  },
  {
    path: "docs/modules/database/read-replicas",
    api: ["database", "functions", "integrations/postgres"],
    examples: [],
  },
  {
    path: "docs/modules/database/views",
    api: ["database"],
    examples: [],
  },
  {
    path: "docs/modules/database/hooks-and-audit",
    api: ["database"],
    examples: [],
  },
  {
    path: "docs/modules/database/mysql",
    api: ["database", "config", "integrations/mysql"],
    examples: ["apps/docs/examples/setup/mysql.ts"],
  },
  {
    path: "docs/modules/database/mongodb",
    api: ["database", "config", "integrations/mongodb"],
    examples: ["apps/docs/examples/setup/mongodb.ts"],
  },
  {
    path: "docs/modules/database/index",
    api: ["services"],
    examples: ["examples/data-model/src/services/users/service.ts"],
  },
  {
    path: "docs/modules/database/define",
    api: ["database", "config"],
    examples: ["examples/data-model/src/services/database/service.ts"],
  },
  {
    path: "docs/modules/database/schema",
    api: ["database", "schema"],
    examples: ["examples/data-model/src/services/database/entities/membership.entity.ts"],
  },
  {
    path: "docs/modules/database/queries",
    api: ["database", "functions"],
    examples: ["examples/data-model/src/services/users/functions/update-user-email.function.ts"],
  },
  {
    path: "docs/modules/database/generated-schemas",
    api: ["database", "schema"],
    examples: ["examples/data-model/src/services/users/functions/register-member.function.ts"],
  },
  {
    path: "docs/modules/database/models",
    api: ["database"],
    examples: ["examples/data-model/src/services/database/entities/user.entity.ts"],
  },
  {
    path: "docs/modules/database/overrides",
    api: ["database"],
    examples: ["examples/data-model/src/services/database/service.ts"],
  },
  {
    path: "docs/modules/database/transactions",
    api: ["database"],
    examples: ["examples/data-model/src/services/users/functions/register-member.function.ts"],
  },
  {
    path: "docs/modules/database/migrations",
    api: ["database"],
    examples: ["examples/data-model/tests/migrations.test.ts"],
  },
  {
    path: "docs/modules/database/better-auth",
    api: ["database", "routes"],
    examples: [
      "examples/auth/src/services/auth/service.ts",
      "examples/auth/src/services/database/entities/auth.entities.ts",
    ],
  },
  {
    path: "docs/modules/database/testing",
    api: ["database", "testing"],
    examples: ["examples/data-model/tests/data-model.test.ts"],
  },
  {
    path: "guides/database/register-users-in-a-transaction",
    api: ["database", "functions", "routes"],
    examples: ["examples/data-model/src/services/users/functions/register-member.function.ts"],
  },
] satisfies readonly { path: string; api: readonly ApiPackage[]; examples: readonly string[] }[];
