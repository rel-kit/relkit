/**
 * The rules of an exported service (design D1, D7, D14, D18): `export.ts` holds one default export of
 * `exportService` over the folder's own service, with props and hooks imported from their own modules;
 * hooks are listed and declared; the service depends on no unexported service, imports nothing outside
 * its folder and `src/lib/`, and runs no raw SQL. One failing and one passing case per rule.
 */
import { describe, expect, test } from "bun:test";
import { exportServiceFindings } from "../../packages/cli/src/compiler/check-probes/export-service-checks.ts";
import { at, packageScope } from "./export-check-harness.ts";

const SERVICE = `import { defineService } from "relkit/services";
export const moyasar = defineService({ functions: ["moyasar.charge"] });`;
const HOOK = `import { s } from "relkit/schema";
import { exportService } from "relkit/services";
export const getCustomer = exportService.hook({ description: "x", input: s.string(), output: s.string() });`;
const PROPS = `import { s } from "relkit/schema";
export const props = s.object({ currency: s.string() });`;
const EXPORT = `import { exportService } from "relkit/services";
import { getCustomer } from "./hooks/get-customer.hook.js";
import { props } from "./props.js";
import { moyasar } from "./service.js";
export default exportService(moyasar, {
  props,
  hooks: { getCustomer },
  dev: { hooks: { getCustomer: async () => "dev" } },
});`;
const CHARGE = `import { defineFunction } from "relkit/functions";
import { round } from "../../../lib/money.js";
export const charge = defineFunction({
  dependencies: { hooks: ["moyasar.getCustomer"], functions: ["moyasar.refund"], databases: ["database"] },
  handler: async (input, context) => context.hooks.moyasar.getCustomer(input),
});`;

/** The findings of a package whose `moyasar` folder holds the given files over a valid baseline. */
function check(files: Readonly<Record<string, string | undefined>>) {
  const base: Record<string, string | undefined> = {
    "service.ts": SERVICE,
    "export.ts": EXPORT,
    "props.ts": PROPS,
    "hooks/get-customer.hook.ts": HOOK,
    "functions/charge.function.ts": CHARGE,
    ...files,
  };
  return exportServiceFindings(
    packageScope({
      "src/lib/money.ts": "export const round = (n: number) => n;",
      "src/services/reports/service.ts": SERVICE.replace("moyasar", "reports"),
      "src/services/subscriptions/service.ts": SERVICE.replace("moyasar", "subscriptions"),
      "src/services/subscriptions/export.ts": `import { exportService } from "relkit/services";
import { subscriptions } from "./service.js";
export default exportService(subscriptions);`,
      ...Object.fromEntries(
        Object.entries(base)
          .filter((entry): entry is [string, string] => entry[1] !== undefined)
          .map(([path, text]) => [`src/services/moyasar/${path}`, text]),
      ),
    }),
  );
}

const codes = (files: Readonly<Record<string, string | undefined>>) =>
  at(check(files)).map((line) => line.split(" ")[1]);

describe("export.ts", () => {
  test("a well-formed package passes every rule", () => {
    expect(at(check({}))).toEqual([]);
  });

  test("a named export instead of the default", () => {
    const found = check({
      "export.ts": EXPORT.replace(
        "export default exportService",
        "export const exported = exportService",
      ),
    });
    expect(at(found)).toEqual(["src/services/moyasar/export.ts:5 RELKIT_SERVICE_EXPORT_FILE"]);
    expect(found[0]!.suggestion).toContain("export default");
  });

  test("another export beside the default", () => {
    expect(codes({ "export.ts": `${EXPORT}\nexport const extra = 1;` })).toEqual([
      "RELKIT_SERVICE_EXPORT_FILE",
    ]);
  });

  test("a default that is not exportService", () => {
    expect(codes({ "export.ts": "export default 1;" })).toEqual(["RELKIT_SERVICE_EXPORT_FILE"]);
  });

  test("a service that is not the folder's own", () => {
    expect(
      codes({ "export.ts": EXPORT.replace("./service.js", "../reports/service.js") }),
    ).toContain("RELKIT_SERVICE_EXPORT_FILE");
  });

  test("props and hooks written inline", () => {
    const found = check({
      "export.ts": EXPORT.replace("  props,\n", "  props: s.object({}),\n").replace(
        "hooks: { getCustomer }",
        "hooks: { getCustomer: exportService.hook({}) }",
      ),
    });
    expect(
      found.map(({ code, message }) => `${code} ${message.split(" ").slice(0, 3).join(" ")}`),
    ).toEqual(["RELKIT_SERVICE_EXPORT_FILE The props of", "RELKIT_SERVICE_EXPORT_FILE A hook of"]);
  });
});

describe("hooks", () => {
  test("a listed hook that is not declared", () => {
    const found = check({
      "functions/charge.function.ts": CHARGE.replace(
        '"moyasar.getCustomer"',
        '"moyasar.getCustomer", "moyasar.getRegion"',
      ),
    });
    expect(at(found)).toEqual([
      "src/services/moyasar/functions/charge.function.ts:4 RELKIT_SERVICE_EXPORT_HOOK_UNDECLARED",
    ]);
    expect(found[0]!.message).toContain("charge");
  });

  test("a declared hook nobody lists warns", () => {
    const found = check({
      "functions/charge.function.ts": CHARGE.replace('hooks: ["moyasar.getCustomer"], ', ""),
    });
    expect(found.map(({ code, severity }) => `${code} ${severity}`)).toEqual([
      "RELKIT_SERVICE_EXPORT_HOOK_UNUSED warning",
    ]);
  });

  test("a required hook without a dev implementation warns", () => {
    const found = check({
      "export.ts": EXPORT.replace('  dev: { hooks: { getCustomer: async () => "dev" } },\n', ""),
    });
    expect(found.map(({ code, severity }) => `${code} ${severity}`)).toEqual([
      "RELKIT_SERVICE_EXPORT_DEV_VALUE warning",
    ]);
  });

  test("a hook with a default needs no dev implementation", () => {
    expect(
      codes({
        "export.ts": EXPORT.replace('  dev: { hooks: { getCustomer: async () => "dev" } },\n', ""),
        "hooks/get-customer.hook.ts": HOOK.replace(
          "output: s.string() }",
          'output: s.string(), default: () => "x" }',
        ),
      }),
    ).toEqual([]);
  });

  test("a hook imported by default reads that hook's default", () => {
    const found = codes({
      "export.ts": EXPORT.replace(
        'import { getCustomer } from "./hooks/get-customer.hook.js";',
        'import getCustomer from "./hooks/get-customer.hook.js";',
      ).replace('  dev: { hooks: { getCustomer: async () => "dev" } },\n', ""),
      "hooks/get-customer.hook.ts": `${HOOK}\nexport default getCustomer;`.replace(
        "export const getCustomer",
        "const getCustomer",
      ),
    });
    expect(found).toContain("RELKIT_SERVICE_EXPORT_DEV_VALUE");
  });

  test("a hook exported from a list reads that hook's default", () => {
    const found = codes({
      "export.ts": EXPORT.replace('  dev: { hooks: { getCustomer: async () => "dev" } },\n', ""),
      "hooks/get-customer.hook.ts": `${HOOK.replace("export const", "const")}\nexport { getCustomer };`,
    });
    expect(found).toContain("RELKIT_SERVICE_EXPORT_DEV_VALUE");
  });

  test("another hook's default in the same file does not count", () => {
    expect(
      codes({
        "export.ts": EXPORT.replace('  dev: { hooks: { getCustomer: async () => "dev" } },\n', ""),
        "hooks/get-customer.hook.ts": `${HOOK}
export const other = exportService.hook({ description: "y", input: s.string(), output: s.string(), default: () => "y" });`,
      }),
    ).toEqual(["RELKIT_SERVICE_EXPORT_DEV_VALUE"]);
  });
});

describe("what an exported service may reach", () => {
  test("a dependency on a service that is not exported", () => {
    expect(
      codes({
        "functions/charge.function.ts": CHARGE.replace('"moyasar.refund"', '"reports.daily"'),
      }),
    ).toEqual(["RELKIT_SERVICE_EXPORT_CROSS_SERVICE"]);
  });

  test("a dependency on an exported sibling passes", () => {
    expect(
      codes({
        "functions/charge.function.ts": CHARGE.replace('"moyasar.refund"', '"subscriptions.renew"'),
      }),
    ).toEqual([]);
  });

  test("an import from the host", () => {
    const found = check({
      "functions/charge.function.ts": `import { env } from "../../../platform/env.js";\n${CHARGE}`,
    });
    expect(at(found)).toEqual([
      "src/services/moyasar/functions/charge.function.ts:1 RELKIT_SERVICE_EXPORT_OUTSIDE_IMPORT",
    ]);
    expect(found[0]!.message).toContain("src/platform/env.ts");
  });

  test("an alias import from the host", () => {
    expect(
      codes({
        "functions/charge.function.ts": `import { env } from "#platform/env.js";\n${CHARGE}`,
      }),
    ).toEqual(["RELKIT_SERVICE_EXPORT_OUTSIDE_IMPORT"]);
  });

  test("sql from a namespace import", () => {
    expect(
      codes({
        "functions/charge.function.ts": `import * as db from "relkit/database";\n${CHARGE.replace(
          "context.hooks.moyasar.getCustomer(input)",
          "db.sql`select 1`",
        )}`,
      }),
    ).toEqual(["RELKIT_SERVICE_EXPORT_RAW_SQL"]);
  });

  test("raw SQL", () => {
    expect(
      codes({
        "functions/charge.function.ts": `import { sql } from "relkit/database";
import { defineFunction } from "relkit/functions";
export const charge = defineFunction({
  dependencies: { hooks: ["moyasar.getCustomer"] },
  handler: async (input, context) => context.database.query(sql\`select 1\`),
});`,
      }),
    ).toEqual(["RELKIT_SERVICE_EXPORT_RAW_SQL", "RELKIT_SERVICE_EXPORT_RAW_SQL"]);
  });
});

describe("a project without export.ts", () => {
  test("is not checked", () => {
    expect(
      exportServiceFindings(packageScope({ "src/services/orders/service.ts": SERVICE })),
    ).toEqual([]);
  });
});
