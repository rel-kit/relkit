/** Defines the entries and dependencies delivered by selected provider additions, keeping backend choices explicit in generated platform source. */

import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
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
  redis: ["REDIS_URL"],
  s3: ["S3_ENDPOINT", "S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"],
} as const;

/**
 * Builds an entry with no options: it reads its variables from the entry key.
 * @param entry - The entry function: `postgres`, `redis` or `s3`.
 * @returns Its source, import, dependency and the variables to list in `.env.example`.
 */
function entryDefinition(entry: keyof typeof ENTRY_VARIABLES): ProviderDefinition {
  return {
    adapter: entry,
    expression: `${entry}()`,
    imports: [`import { ${entry} } from "@relkit/${entry}";`],
    dependencies: [`@relkit/${entry}`],
    environment: [],
    variables: ENTRY_VARIABLES[entry],
  };
}

/**
 * Builds source, imports and dependencies for an AWS-wrapped resource.
 * @param adapter - Underlying Redis or S3 resource adapter.
 * @param expression - Rendered AWS/resource constructor expression.
 * @returns The provider definition using AWS and its underlying resource adapter.
 */
function awsDefinition(adapter: "redis" | "s3", expression: string): ProviderDefinition {
  return {
    adapter: "aws",
    expression,
    imports: [
      `import { aws } from "@relkit/aws";`,
      `import { ${adapter} } from "@relkit/${adapter}";`,
    ],
    dependencies: ["@relkit/aws", `@relkit/${adapter}`],
    environment: [],
  } as ProviderDefinition;
}

/**
 * Builds an externally connected Cloudflare KV or R2 definition.
 * @param adapter - Cloudflare KV or R2 resource adapter.
 * @returns The selected Cloudflare adapter source and required environment declarations.
 */
function connectedCloudflare(adapter: "kv" | "r2"): ProviderDefinition {
  const r2 = adapter === "r2";
  return {
    adapter,
    expression: r2
      ? `r2({ accountId: binding.string("CLOUDFLARE_ACCOUNT_ID"), bucketName: binding.string("CLOUDFLARE_R2_BUCKET"), credentials: { accessKeyId: binding.secret("CLOUDFLARE_R2_ACCESS_KEY_ID"), secretAccessKey: binding.secret("CLOUDFLARE_R2_SECRET_ACCESS_KEY") } })`
      : `kv({ accountId: binding.string("CLOUDFLARE_ACCOUNT_ID"), namespaceId: binding.string("CLOUDFLARE_KV_NAMESPACE_ID"), apiToken: binding.secret("CLOUDFLARE_API_TOKEN") })`,
    imports: [
      `import { env as binding } from "relkit/config";`,
      `import { ${adapter} } from "@relkit/cloudflare";`,
    ],
    dependencies: ["@relkit/cloudflare"],
    environment: r2
      ? [
          { name: "CLOUDFLARE_ACCOUNT_ID", definition: "env.string()" },
          { name: "CLOUDFLARE_R2_BUCKET", definition: "env.string()" },
          { name: "CLOUDFLARE_R2_ACCESS_KEY_ID", definition: "env.secret()" },
          { name: "CLOUDFLARE_R2_SECRET_ACCESS_KEY", definition: "env.secret()" },
        ]
      : [
          { name: "CLOUDFLARE_ACCOUNT_ID", definition: "env.string()" },
          { name: "CLOUDFLARE_KV_NAMESPACE_ID", definition: "env.string()" },
          { name: "CLOUDFLARE_API_TOKEN", definition: "env.secret()" },
        ],
  };
}

/**
 * Pure constructors and warnings shared by provider profile selection.
 */
export const providerDefinitions = {
  awsDefinition,
  connectedCloudflare,
  entryDefinition,
};

/**
 * Chooses the key of a new entry: `default`, so features need no `connection`, unless a provider
 * other than the store's own is requested.
 * @param capability - Requested feature kind.
 * @param provider - Requested provider adapter.
 * @param source - Requested infrastructure source.
 * @returns The entry key.
 */
export function defaultProviderProfile(
  capability: "cache" | "bucket" | "event" | "job",
  provider?: string,
  source?: "docker" | "connected" | "aws",
): string {
  if (provider === "cloudflare-kv" || provider === "cloudflare-r2") return provider;
  if (source === "aws")
    return capability === "cache" || capability === "bucket" ? "aws" : "default";
  return "default";
}

/**
 * Requires an existing AWS/Pulumi deployment before planning AWS resources.
 * @param available - Whether declaration discovery found AWS/Pulumi deployment support.
 * @returns Completion when deployment exists; otherwise a usage error is thrown.
 */
export function requireAwsDeployment(available: boolean): void {
  if (!available) {
    throw new AddScaffoldError(
      ADD_FAILURE_CODES.usage,
      "AWS resource scaffolding requires an existing AWS/Pulumi deployment.",
    );
  }
}
