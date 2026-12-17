/**
 * The sibling entity rule (design D18): a function of one exported service that reads an entity of
 * another, through a property, an element access, destructuring, or a `defineDatabase` reached through
 * a namespace import, reports `RELKIT_SERVICE_EXPORT_SIBLING_ENTITY`; its own entities pass.
 */
import { expect, test } from "bun:test";
import { siblingEntityFindings } from "../../packages/cli/src/compiler/check-probes/export-sibling-checks.ts";
import { packageScope } from "./export-check-harness.ts";

const ENTITY = `import { defineEntity } from "relkit/database";
export const Payment = defineEntity({ name: "Payment", fields: {} });`;
const DATABASE = `import { defineDatabase } from "relkit/database";
import { Payment } from "../moyasar/entities/payment.entity.js";
export const database = defineDatabase({ entities: { payments: Payment } });`;

/** The sibling findings of `plans` when its function's handler body is `body`. */
function findings(body: string, database = DATABASE) {
  const scope = packageScope({
    "src/services/database/service.ts": database,
    "src/services/moyasar/service.ts": `import { defineService } from "relkit/services";
export const moyasar = defineService({ functions: ["moyasar.status"] });`,
    "src/services/moyasar/export.ts": `import { exportService } from "relkit/services";
import { moyasar } from "./service.js";
export default exportService(moyasar);`,
    "src/services/moyasar/entities/payment.entity.ts": ENTITY,
    "src/services/plans/service.ts": `import { defineService } from "relkit/services";
export const plans = defineService({ functions: ["plans.count"] });`,
    "src/services/plans/export.ts": `import { exportService } from "relkit/services";
import { plans } from "./service.js";
export default exportService(plans);`,
    "src/services/plans/functions/count.function.ts": `import { defineFunction } from "relkit/functions";
export const count = defineFunction({
  dependencies: { databases: ["database"] },
  handler: async (_input, context) => { ${body} },
});`,
  });
  return siblingEntityFindings(scope.services.get("plans")!, scope).map(({ code }) => code);
}

const CODE = ["RELKIT_SERVICE_EXPORT_SIBLING_ENTITY"];

test("a property read of a sibling's entity", () => {
  expect(findings("return context.database.payments.findMany({});")).toEqual(CODE);
});

test("an element access of a sibling's entity", () => {
  expect(findings('return context.database["payments"].findMany({});')).toEqual(CODE);
  expect(findings("return context.databases.main['payments'].findMany({});")).toEqual(CODE);
});

test("a destructured sibling's entity", () => {
  expect(findings("const { payments } = context.database; return payments;")).toEqual(CODE);
  expect(findings("const { payments: rows } = context.database; return rows;")).toEqual(CODE);
  expect(
    findings("const { database: { payments } } = context; return payments;"),
  ).toEqual(CODE);
});

test("a defineDatabase reached through a namespace import", () => {
  const database = DATABASE.replace(
    'import { defineDatabase } from "relkit/database";',
    'import * as db from "relkit/database";',
  ).replace("= defineDatabase(", "= db.defineDatabase(");
  expect(findings("return context.database.payments.findMany({});", database)).toEqual(CODE);
});

test("reads that are not a sibling's entity pass", () => {
  expect(findings('return context.database["orders"].findMany({});')).toEqual([]);
  expect(findings("const { orders } = context.database; return orders;")).toEqual([]);
  expect(findings("const { payments } = input as never; return payments;")).toEqual([]);
});
