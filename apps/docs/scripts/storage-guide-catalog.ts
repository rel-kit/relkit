/** Defines storage navigation and grouped bucket/function source relations as pure documentation catalog data. */
import type { ApiPackage } from "./documentation-catalog.js";
import { relation } from "./guide-catalog-helpers.js";

export const storageGuideGroup = {
  directory: "docs/build/buckets",
  title: "Buckets",
  icon: "HardDrive",
  pages: ["index", "define", "upload"],
} as const;

/** Buckets pages still under `docs/modules/storage`, listed at the end of the Buckets sidebar group
 * until their own task moves them: local storage to Run and operate. */
export const storageInterimGroup = {
  directory: "docs/modules/storage",
  title: "Buckets",
  icon: "HardDrive",
  pages: ["local-storage"],
} as const;

export const storageGuideRelations = [
  ...storageGuideGroup.pages.map((page) => `docs/build/buckets/${page}`),
  ...storageInterimGroup.pages.map((page) => `docs/modules/storage/${page}`),
].map((path) => ({
  path,
  api: ["buckets", "functions"] satisfies readonly ApiPackage[],
  examples: [
    "examples/commerce/src/services/assets/buckets/assets.bucket.ts",
    "examples/commerce/src/services/assets/functions/upload-assets.function.ts",
  ],
}));

export const uploadGuideRelation = relation(
  "guides/storage/upload-product-images",
  ["buckets", "functions", "app", "config", "schema", "routes", "services", "integrations/s3"],
  ["examples/commerce/src/services/assets/functions/upload-assets.function.ts"],
);
