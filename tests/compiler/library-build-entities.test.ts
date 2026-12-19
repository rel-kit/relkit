/**
 * An exported service's entities in its library build (design D13; task 5.1): the contract records
 * each entity of the service's `entities/` folder with its registered key, table, fields and their
 * columns, indexes and relations, and narrows the drivers to those its keys run on; an entity that
 * relates to an entity outside that folder fails the build with `RELKIT_SERVICE_EXPORT_ENTITY_RELATION`.
 */
import { expect, test } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { build, project } from "./library-build-fixture.ts";

registerCommandCleanup();

/** A field of the contract, with the defaults of a plain required column. */
const field = (name: string, kind: string, column: string, extra: object = {}) => ({
  name,
  kind,
  column,
  nullable: false,
  primary: false,
  unique: false,
  index: false,
  ...extra,
});
const key = field("id", "integer", "id", { primary: true, unique: true });

test("the contract records the entities of the exported service", async () => {
  const root = await project("entities-package");
  const built = await build(root);
  expect(built.code, built.output).toBe(0);
  const contract = JSON.parse(
    await readFile(join(root, ".relkit/generated/contract.json"), "utf8"),
  ) as Record<string, { drivers: string[]; entities: unknown[] }>;
  const moyasar = contract["moyasar"]!;
  // Integer keys run on every SQL driver and not on MongoDB.
  expect(moyasar.drivers).toEqual(["sqlite", "postgres", "mysql"]);
  expect(moyasar.entities).toEqual([
    {
      key: "payments",
      name: "Payment",
      table: "payments",
      fields: [
        key,
        field("orderId", "string", "order_id", { index: true }),
        field("amount", "integer", "amount"),
        field("email", "string", "email"),
      ],
      indexes: [],
      uniques: [],
      relations: [],
    },
    {
      key: "refunds",
      name: "Refund",
      table: "refunds",
      fields: [key, field("amount", "integer", "amount")],
      indexes: [],
      uniques: [],
      relations: [{ field: "payment", kind: "belongsTo", target: "Payment", column: "payment_id" }],
    },
  ]);
}, 120_000);

test("an entity that relates outside the service's entities fails the build", async () => {
  const root = await project("entities-package");
  await mkdir(join(root, "src/services/database/entities"));
  await writeFile(
    join(root, "src/services/database/entities/ledger.entity.ts"),
    `import { defineEntity } from "relkit/database";

export const Ledger = defineEntity("Ledger", (t) => ({ id: t.id(), name: t.string() }));
`,
  );
  const service = join(root, "src/services/database/service.ts");
  await writeFile(
    service,
    (await readFile(service, "utf8"))
      .replace(
        'import { Refund } from "../moyasar/entities/refund.entity.js";',
        'import { Refund } from "../moyasar/entities/refund.entity.js";\nimport { Ledger } from "./entities/ledger.entity.js";',
      )
      .replace("refunds: Refund }", "refunds: Refund, ledgers: Ledger }"),
  );
  const refund = join(root, "src/services/moyasar/entities/refund.entity.ts");
  await writeFile(
    refund,
    (await readFile(refund, "utf8"))
      .replace(
        'import { Payment } from "./payment.entity.js";',
        'import { Payment } from "./payment.entity.js";\nimport { Ledger } from "../../database/entities/ledger.entity.js";',
      )
      .replace(
        "amount: t.integer(),",
        "amount: t.integer(),\n  ledger: () => t.belongsTo(Ledger),",
      ),
  );
  const built = await build(root);
  expect(built.code).not.toBe(0);
  expect(built.output).toContain("RELKIT_SERVICE_EXPORT_ENTITY_RELATION");
  expect(built.output).toContain(
    "src/services/moyasar/entities/refund.entity.ts relates to Ledger from src/services/database/entities/ledger.entity.ts, outside the entities of the exported service moyasar.",
  );
}, 120_000);
