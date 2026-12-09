/** Links the integration module pages that stay under Modules to their contracts and examples. */
import { relation } from "./guide-catalog-helpers.js";

export const operationsGuideRelations = [
  relation(
    "docs/modules/integrations/index",
    ["integrations/redis", "integrations/s3"],
    ["apps/docs/examples/landing/catalog.ts"],
  ),
  relation(
    "docs/modules/integrations/provider-authoring",
    ["provider"],
    ["apps/docs/examples/public-api/provider.ts"],
  ),
  relation(
    "docs/modules/integrations/provider-kit",
    ["testing", "provider", "cli-api"],
    [
      "templates/provider-starter/tests/conformance.test.ts",
      "packages/testing/tests/conformance/local-storage.test.ts",
    ],
  ),
  relation(
    "docs/modules/integrations/local-providers",
    ["providers-local"],
    ["apps/docs/examples/public-api/local.ts"],
  ),
  relation(
    "docs/build/services/context-values",
    ["app", "config"],
    ["apps/docs/examples/public-api/context.ts"],
  ),
] as const;
