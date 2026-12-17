/**
 * What a library build refuses or survives (design D20): development values written through a
 * namespace import are still cut; `dev` values from another module or a constant only `dev` uses,
 * an import only the package's own resolver loads and a package the manifest does not list stop the
 * build; and a failed build leaves the last `dist/` as it was.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { build, project } from "./library-build-fixture.ts";

registerCommandCleanup();

const EXPORT = "src/services/moyasar/export.ts";

/** Rewrites the fixture's `export.ts`. */
async function rewriteExport(root: string, edit: (source: string) => string) {
  const path = join(root, EXPORT);
  await writeFile(path, edit(await readFile(path, "utf8")));
}

test("dev values written through a namespace import are still cut", async () => {
  const root = await project("exported-service-library");
  await rewriteExport(root, (source) =>
    source
      .replace(
        'import { exportService } from "relkit/services";',
        'import * as services from "relkit/services";',
      )
      .replace("export default exportService(", "export default services.exportService("),
  );
  const result = await build(root);
  expect(result.code, result.output).toBe(0);
  const script = await readFile(join(root, "dist/services/moyasar/export.js"), "utf8");
  expect(script).not.toContain("dev-only.example");
  expect(script).not.toContain("sandbox: true");
}, 120_000);

test("dev values from another module stop the build and keep the last dist", async () => {
  const root = await project("exported-service-library");
  expect((await build(root)).code).toBe(0);
  const before = await readFile(join(root, "dist/services/moyasar/export.js"), "utf8");
  await writeFile(
    join(root, "src/services/moyasar/dev.ts"),
    "/** Development values. */\nexport const devValues = { props: { sandbox: true } };\n",
  );
  await rewriteExport(root, (source) =>
    source
      .replace(/ {2}dev: \{[\s\S]*?\n {2}\},\n/u, "  dev: devValues,\n")
      .replace(
        'import { props } from "./props.js";',
        'import { props } from "./props.js";\nimport { devValues } from "./dev.js";',
      ),
  );
  const result = await build(root);
  expect(result.code).toBe(1);
  expect(result.output).toContain("cannot ship without its dev values");
  expect(await readFile(join(root, "dist/services/moyasar/export.js"), "utf8")).toBe(before);
}, 120_000);

test("an import without its extension stops the build", async () => {
  const root = await project("exported-service-library");
  await writeFile(
    join(root, "src/services/moyasar/money.ts"),
    "/** Formats amounts. */\nexport const halalas = (amount: number) => Math.round(amount * 100);\n",
  );
  await rewriteExport(
    root,
    (source) => `import { halalas } from "./money";\nvoid halalas;\n${source}`,
  );
  const result = await build(root);
  expect(result.code).toBe(1);
  expect(result.output).toContain('src/services/moyasar/export.ts imports "./money"');
}, 120_000);

test("a constant only dev uses stops the build", async () => {
  const root = await project("exported-service-library");
  await rewriteExport(root, (source) =>
    source
      .replace("export default", 'const devCustomer = "sk_dev_constant";\n\nexport default')
      .replace(
        "({ email: `${orderId}@dev-only.example` })",
        "({ email: `${orderId}${devCustomer}` })",
      ),
  );
  const result = await build(root);
  expect(result.code).toBe(1);
  expect(result.output).toContain("devCustomer is used only by dev");
}, 120_000);

test("an import of a package the manifest does not list stops the build", async () => {
  const root = await project("exported-service-library");
  await rewriteExport(
    root,
    (source) => `import { Effect } from "effect";\nvoid Effect;\n${source}`,
  );
  const result = await build(root);
  expect(result.code).toBe(1);
  expect(result.output).toContain('src/services/moyasar/export.ts imports "effect"');
}, 120_000);

test("a type imported through an alias, which only the declarations keep, stops the build", async () => {
  const root = await project("exported-service-library");
  const manifest = JSON.parse(await readFile(join(root, "tsconfig.json"), "utf8"));
  manifest.compilerOptions.paths = { "@app/*": ["./src/*"] };
  await writeFile(join(root, "tsconfig.json"), JSON.stringify(manifest));
  await writeFile(
    join(root, "src/services/moyasar/money.ts"),
    "/** Amounts. */\nexport interface Money { readonly halalas: number }\nexport const zero = (): Money => ({ halalas: 0 });\n",
  );
  await writeFile(
    join(root, "src/services/moyasar/total.ts"),
    '/** Totals. */\nimport type { Money } from "@app/services/moyasar/money.js";\nimport { zero } from "./money.js";\n\nexport const total = (): Money => zero();\n',
  );
  const result = await build(root);
  expect(result.code).toBe(1);
  expect(result.output).toContain('imports "@app/services/moyasar/money.js"');
}, 120_000);
