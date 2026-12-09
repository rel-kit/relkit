/** Links the service pages that stay under Modules to their contracts and examples. */
import { relation } from "./guide-catalog-helpers.js";

export const operationsGuideRelations = [
  relation(
    "docs/build/services/context-values",
    ["app", "config"],
    ["apps/docs/examples/public-api/context.ts"],
  ),
] as const;
