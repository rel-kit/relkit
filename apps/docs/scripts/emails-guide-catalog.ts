/** Emails (Labs): the overview, its pages and the sources their examples come from. */
import type { ApiPackage } from "./documentation-catalog.js";
import { group, relation } from "./guide-catalog-helpers.js";

export const emailsGuideGroup = group("docs/build/emails", "Emails", [
  "index",
  "send",
  "schedule",
  "batch",
  "failures",
  "local-outbox",
  "templates",
  "preview",
  "testing",
]);

const emails = "apps/docs/examples/emails";

export const emailsGuideRelations = [
  relation(
    "docs/build/emails/index",
    ["emails", "functions", "config"] satisfies readonly ApiPackage[],
    [
      `${emails}/order-receipt.email.ts`,
      `${emails}/order-receipt.tsx`,
      `${emails}/send-receipt.function.ts`,
      `${emails}/config.ts`,
    ],
  ),
  relation("docs/build/emails/send", ["emails", "functions"] satisfies readonly ApiPackage[], [
    `${emails}/send-receipt.function.ts`,
    `${emails}/ses-receipt.function.ts`,
  ]),
  relation("docs/build/emails/schedule", ["emails", "functions"] satisfies readonly ApiPackage[], [
    `${emails}/schedule-receipt.function.ts`,
  ]),
  relation("docs/build/emails/batch", ["emails", "functions"] satisfies readonly ApiPackage[], [
    `${emails}/send-receipts.function.ts`,
  ]),
  relation("docs/build/emails/failures", ["emails", "functions"] satisfies readonly ApiPackage[], [
    `${emails}/send-receipt.function.ts`,
  ]),
  relation("docs/build/emails/local-outbox", ["emails", "config"] satisfies readonly ApiPackage[], [
    `${emails}/config.ts`,
  ]),
  relation("docs/build/emails/templates", ["emails", "pdfs"] satisfies readonly ApiPackage[], [
    `${emails}/order-receipt.tsx`,
    `${emails}/components/email-layout.tsx`,
    `${emails}/template-checks.ts`,
  ]),
  relation("docs/build/emails/preview", ["emails"] satisfies readonly ApiPackage[], [
    `${emails}/order-receipt.email.ts`,
  ]),
  relation("docs/build/emails/testing", ["emails", "testing"] satisfies readonly ApiPackage[], [
    "examples/commerce/tests/receipt.test.ts",
  ]),
] as const;
