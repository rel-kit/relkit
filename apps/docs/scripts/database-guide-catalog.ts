/** Defines database navigation and its relations to relkit/database examples without acquiring persistence resources. */
import { feature, type ApiPackage } from "./documentation-catalog.js";

export const databaseFeature = feature(
  "database",
  "Database",
  "Organize application data, choose a database service, and customize persistence.",
  "docs/build/database/index",
  "database",
  [
    ["packages/relkit/src/database/define-database.ts", "defineDatabase"],
    ["packages/relkit/src/database/define-entity.ts", "defineEntity"],
    ["packages/relkit/src/database/sql.ts", "sql"],
  ],
  ["examples/data-model/src/services/database/service.ts"],
);

export const databaseGuideGroup = {
  directory: "docs/build/database",
  title: "Database",
  icon: "Database",
  pages: [
    "index",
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
    "testing",
  ],
} as const;

/** Database pages still under `docs/modules/database`, listed at the end of the Database sidebar
 * group until their own tasks move them: local Docker to Run and operate, MySQL and MongoDB to
 * Integrations. */
export const databaseInterimGroup = {
  directory: "docs/modules/database",
  title: "Database",
  icon: "Database",
  pages: ["local-docker", "mysql", "mongodb"],
} as const;

export const databaseGuideRelations = [
  {
    path: "docs/modules/database/local-docker",
    api: ["database", "config", "app"],
    examples: ["apps/docs/examples/setup/postgresql.ts"],
  },
  {
    path: "docs/build/database/vector-search",
    api: ["database", "functions"],
    examples: ["apps/docs/examples/setup/vector-search.ts"],
  },
  {
    path: "docs/build/database/filters",
    api: ["database"],
    examples: [],
  },
  {
    path: "docs/build/database/read-replicas",
    api: ["database", "functions", "integrations/postgres"],
    examples: [],
  },
  {
    path: "docs/build/database/views",
    api: ["database"],
    examples: [],
  },
  {
    path: "docs/build/database/hooks-and-audit",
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
    path: "docs/build/database/index",
    api: ["services"],
    examples: ["examples/data-model/src/services/users/service.ts"],
  },
  {
    path: "docs/build/database/define",
    api: ["database", "config"],
    examples: ["examples/data-model/src/services/database/service.ts"],
  },
  {
    path: "docs/build/database/schema",
    api: ["database", "schema"],
    examples: ["examples/data-model/src/services/database/entities/membership.entity.ts"],
  },
  {
    path: "docs/build/database/queries",
    api: ["database", "functions"],
    examples: ["examples/data-model/src/services/users/functions/update-user-email.function.ts"],
  },
  {
    path: "docs/build/database/generated-schemas",
    api: ["database", "schema"],
    examples: ["examples/data-model/src/services/users/functions/register-member.function.ts"],
  },
  {
    path: "docs/build/database/models",
    api: ["database"],
    examples: ["examples/data-model/src/services/database/entities/user.entity.ts"],
  },
  {
    path: "docs/build/database/overrides",
    api: ["database"],
    examples: ["examples/data-model/src/services/database/service.ts"],
  },
  {
    path: "docs/build/database/transactions",
    api: ["database"],
    examples: ["examples/data-model/src/services/users/functions/register-member.function.ts"],
  },
  {
    path: "docs/build/database/migrations",
    api: ["database"],
    examples: ["examples/data-model/tests/migrations.test.ts"],
  },
  {
    path: "docs/build/database/testing",
    api: ["database", "testing"],
    examples: ["examples/data-model/tests/data-model.test.ts"],
  },
  {
    path: "guides/database/register-users-in-a-transaction",
    api: ["database", "functions", "routes"],
    examples: ["examples/data-model/src/services/users/functions/register-member.function.ts"],
  },
] satisfies readonly { path: string; api: readonly ApiPackage[]; examples: readonly string[] }[];
