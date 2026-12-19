/**
 * Several exported services in one package (design D18; task 6.1): `plans` calls the public
 * `moyasar.status` of its sibling, and the contract records the sibling. A function of one exported
 * service that reads an entity of another fails the check with `RELKIT_SERVICE_EXPORT_SIBLING_ENTITY`,
 * which names the public functions of the entity's service.
 */
import { expect, test } from "bun:test";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { build, project } from "./library-build-fixture.ts";

registerCommandCleanup();

test("the contract records the sibling an exported service calls", async () => {
  const root = await project("import-package");
  await cp("tests/fixtures/imports/sibling-package", root, { recursive: true });
  const built = await build(root);
  expect(built.code, built.output).toBe(0);
  const contract = JSON.parse(
    await readFile(join(root, ".relkit/generated/contract.json"), "utf8"),
  ) as Record<string, { readonly siblings: readonly string[] }>;
  expect(contract["plans"]!.siblings).toEqual(["moyasar"]);
  expect(contract["moyasar"]!.siblings).toEqual([]);
}, 240_000);

test("an exported service that reads a sibling's entity fails the build", async () => {
  const root = await project("entities-package");
  const folder = join(root, "src/services/plans");
  await mkdir(join(folder, "functions"), { recursive: true });
  await writeFile(
    join(folder, "service.ts"),
    `import { defineService } from "relkit/services";

export const plans = defineService({ functions: ["plans.count"] });
`,
  );
  await writeFile(
    join(folder, "export.ts"),
    `import { exportService } from "relkit/services";
import { plans } from "./service.js";

export default exportService(plans, { description: "Counts the payments." });
`,
  );
  await writeFile(
    join(folder, "functions/count.function.ts"),
    `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const count = defineFunction({
  input: s.object({}),
  output: s.number(),
  dependencies: { databases: ["database"] },
  handler: async (_input, context) => (await context.database.payments.findMany({})).length,
});
`,
  );
  const built = await build(root);
  expect(built.code).not.toBe(0);
  expect(built.output).toContain("RELKIT_SERVICE_EXPORT_SIBLING_ENTITY");
  expect(built.output).toContain("moyasar.list");
}, 240_000);
