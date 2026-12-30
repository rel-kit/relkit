/** Upgrade guides: one page per release from 0.9, runtime moves, the optional layout move, and their evidence. */
import { group, relation } from "./guide-catalog-helpers.js";

export const upgradeGuideGroup = group("guides/upgrade", "Upgrade guides", [
  "index",
  "relkit-1-11",
  "better-auth-1-7-32",
  "bun-1-4-1",
  "relkit-1-3",
  "relkit-1-0",
  "relkit-0-14",
  "relkit-0-13",
  "relkit-0-12",
  "relkit-0-11",
  "relkit-0-10",
  "relkit-0-9",
  "grouped-services",
]);

export const upgradeGuideRelations = [
  relation("guides/upgrade/index", ["app"], []),
  relation("guides/upgrade/relkit-0-13", ["app", "database", "cli-api"], []),
  relation("guides/upgrade/relkit-0-12", ["testing"], []),
  relation("guides/upgrade/relkit-0-11", ["agents", "agent-adapters"], []),
  relation("guides/upgrade/relkit-0-10", ["realtime"], []),
  relation(
    "guides/upgrade/relkit-0-9",
    ["functions", "routes"],
    ["apps/docs/tests/migrate-0-9.test.ts"],
  ),
  relation(
    "guides/upgrade/grouped-services",
    ["services", "functions"],
    ["packages/cli/tests/migration/layout.probe.ts"],
  ),
  relation("guides/upgrade/relkit-1-11", ["cli-api"], []),
  relation("guides/upgrade/relkit-1-3", ["services", "cli-api"], []),
  relation("guides/upgrade/relkit-1-0", ["app"], []),
  relation("guides/upgrade/relkit-0-14", ["app"], []),
  relation("guides/upgrade/bun-1-4-1", ["cli-api"], []),
  relation("guides/upgrade/better-auth-1-7-32", ["better-auth"], []),
] as const;
