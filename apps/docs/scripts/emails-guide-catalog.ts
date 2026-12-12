/** Emails (Labs): the overview page and the sources its examples come from. */
import type { ApiPackage } from "./documentation-catalog.js";
import { group, relation } from "./guide-catalog-helpers.js";

export const emailsGuideGroup = group("docs/build/emails", "Emails", ["index"]);

export const emailsGuideRelations = [
  relation(
    "docs/build/emails/index",
    ["emails", "functions", "config"] satisfies readonly ApiPackage[],
    [
      "apps/docs/examples/emails/welcome.email.ts",
      "apps/docs/examples/emails/welcome.tsx",
      "apps/docs/examples/emails/sign-up.function.ts",
      "apps/docs/examples/emails/config.ts",
    ],
  ),
] as const;
