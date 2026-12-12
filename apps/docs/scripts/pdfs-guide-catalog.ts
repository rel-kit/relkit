/** PDFs (Labs): the overview, its pages and the sources their examples come from. */
import type { ApiPackage } from "./documentation-catalog.js";
import { group, relation } from "./guide-catalog-helpers.js";

export const pdfsGuideGroup = group("docs/build/pdfs", "PDFs", [
  "index",
  "fonts-and-images",
  "blocks",
  "preview",
]);

const pdfs = "apps/docs/examples/pdfs";

export const pdfsGuideRelations = [
  relation(
    "docs/build/pdfs/index",
    ["pdfs", "functions", "buckets"] satisfies readonly ApiPackage[],
    [`${pdfs}/invoice.pdf.ts`, `${pdfs}/invoice.tsx`, `${pdfs}/store-invoice.function.ts`],
  ),
  relation("docs/build/pdfs/fonts-and-images", ["pdfs"] satisfies readonly ApiPackage[], [
    `${pdfs}/blocks/page-header.tsx`,
  ]),
  relation("docs/build/pdfs/blocks", ["pdfs"] satisfies readonly ApiPackage[], [
    `${pdfs}/blocks/page-header.tsx`,
    `${pdfs}/invoice.tsx`,
  ]),
  relation("docs/build/pdfs/preview", ["pdfs"] satisfies readonly ApiPackage[], [
    `${pdfs}/invoice.pdf.ts`,
  ]),
] as const;
