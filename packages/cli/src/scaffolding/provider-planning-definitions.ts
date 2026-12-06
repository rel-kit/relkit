/** Defines the entries and dependencies delivered by selected provider additions, keeping backend choices explicit in generated platform source. */

import type { ScaffoldDependencyName } from "create-relkit/scaffold-catalog";

/**
 * Provider constructor source, imports, dependencies and environment declarations.
 */
export interface ProviderDefinition {
  readonly adapter: string;
  readonly expression: string;
  readonly imports: readonly string[];
  readonly dependencies: readonly ScaffoldDependencyName[];
  /** Required `defineEnv` declarations; an entry that reads variables by key declares none. */
  readonly environment: readonly { readonly name: string; readonly definition: string }[];
  /** Variables the entry reads, listed blank in `.env.example`, by the entry `default`'s names. */
  readonly variables?: readonly string[];
  readonly warning?: { readonly code: string; readonly message: string };
}

/** The variables each entry function reads for the entry `default`. */
const ENTRY_VARIABLES = {
  postgres: ["DATABASE_URL"],
  mysql: ["MYSQL_URL"],
  mongo: ["MONGO_URL"],
  redis: ["REDIS_URL"],
  s3: ["S3_ENDPOINT", "S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"],
} as const;

/**
 * Builds an entry with no options: it reads its variables from the entry key.
 * @param entry - The entry function: `postgres`, `mysql`, `mongo`, `redis` or `s3`.
 * @returns Its source, import, dependency and the variables to list in `.env.example`.
 */
function entryDefinition(entry: keyof typeof ENTRY_VARIABLES): ProviderDefinition {
  // `mongo()` comes from `@relkit/mongodb`; every other entry from the package of its name.
  const pack = entry === "mongo" ? "@relkit/mongodb" : (`@relkit/${entry}` as const);
  return {
    adapter: entry,
    expression: `${entry}()`,
    imports: [`import { ${entry} } from "${pack}";`],
    dependencies: [pack],
    environment: [],
    variables: ENTRY_VARIABLES[entry],
  };
}

/**
 * Pure constructors and warnings shared by provider profile selection.
 */
export const providerDefinitions = {
  entryDefinition,
};
