/**
 * The exported-service rules that reach past one service (design D6, D7): a required prop without a
 * `dev` value warns, `props` read outside an exported service fails, and a hook listed by another
 * service is `RELKIT_DEPENDENCY_PRIVATE`. One failing and one passing case per rule.
 */
import { describe, expect, test } from "bun:test";
import { exportProjectFindings } from "../../packages/cli/src/compiler/check-probes/export-props-checks.ts";
import { EXPORT_CODES } from "../../packages/cli/src/compiler/check-probes/export-scope.ts";
import { DIAGNOSTIC_CODES } from "../../packages/relkit/src/diagnostics/codes/index.ts";
import { at, packageScope } from "./export-check-harness.ts";

const SERVICE = `import { defineService } from "relkit/services";
export const moyasar = defineService({ functions: ["moyasar.charge"] });`;
const PROPS = `import { s } from "relkit/schema";
export const props = s.object({ currency: s.string().default("SAR"), merchant: s.string(), note: s.optional(s.string()) });`;
const EXPORT = `import { exportService } from "relkit/services";
import { props } from "./props.js";
import { moyasar } from "./service.js";
export default exportService(moyasar, { props, dev: { props: { merchant: "dev" } } });`;
const ORDERS = `import { defineFunction } from "relkit/functions";
export const place = defineFunction({ handler: async (input, context) => input });`;

/** The findings of a package with an exported `moyasar` and an ordinary `orders` service. */
function check(files: Readonly<Record<string, string>>) {
  return exportProjectFindings(
    packageScope({
      "src/services/moyasar/service.ts": SERVICE,
      "src/services/moyasar/props.ts": PROPS,
      "src/services/moyasar/export.ts": EXPORT,
      "src/services/orders/service.ts": SERVICE.replaceAll("moyasar", "orders"),
      "src/services/orders/functions/place.function.ts": ORDERS,
      ...files,
    }),
  );
}

describe("development props", () => {
  test("every required prop has a dev value", () => {
    expect(at(check({}))).toEqual([]);
  });

  test("a required prop without a dev value warns", () => {
    const found = check({
      "src/services/moyasar/export.ts": EXPORT.replace(', dev: { props: { merchant: "dev" } }', ""),
    });
    expect(found.map(({ code, severity }) => `${code} ${severity}`)).toEqual([
      "RELKIT_SERVICE_EXPORT_DEV_VALUE warning",
    ]);
    expect(found[0]!.message).toContain("merchant");
  });
});

describe("props outside an exported service", () => {
  test("a read in an ordinary service fails", () => {
    const found = check({
      "src/services/orders/functions/place.function.ts": ORDERS.replace(
        "=> input",
        "=> context.props.currency",
      ),
      "src/routes/middleware/tenant.middleware.ts": `import { defineMiddleware } from "relkit/routes";
export default defineMiddleware("*", { handler: async (http, next, { props }) => next() });`,
    });
    expect(at(found)).toEqual([
      "src/services/orders/functions/place.function.ts:2 RELKIT_SERVICE_EXPORT_PROPS_OUTSIDE",
      "src/routes/middleware/tenant.middleware.ts:2 RELKIT_SERVICE_EXPORT_PROPS_OUTSIDE",
    ]);
  });

  test("a read in the exported service passes", () => {
    expect(
      check({
        "src/services/moyasar/functions/charge.function.ts": ORDERS.replace(
          "=> input",
          "=> context.props.currency",
        ),
      }),
    ).toEqual([]);
  });
});

describe("hooks of another service", () => {
  const LISTING = (name: string) => `import { defineFunction } from "relkit/functions";
export const place = defineFunction({ dependencies: { hooks: ["${name}"] }, handler: async (input) => input });`;

  test("a hook listed by another service is private", () => {
    const found = check({
      "src/services/orders/functions/place.function.ts": LISTING("moyasar.getCustomer"),
    });
    expect(at(found)).toEqual([
      "src/services/orders/functions/place.function.ts:2 RELKIT_DEPENDENCY_PRIVATE",
    ]);
    expect(found[0]!.message).toContain("only service moyasar");
  });

  test("the declaring service lists its own hook", () => {
    expect(
      check({
        "src/services/moyasar/functions/charge.function.ts": LISTING("moyasar.getCustomer"),
      }),
    ).toEqual([]);
  });
});

test("every code the export checks report is in the catalog", () => {
  const catalog = new Set(DIAGNOSTIC_CODES.map(({ code }) => code));
  const codes = [...Object.values(EXPORT_CODES), "RELKIT_SERVICE_EXPORT_DRIVER_WIDENED"];
  expect(codes.filter((code) => !catalog.has(code))).toEqual([]);
});

test("a hook of a multi-word service is private to that service", () => {
  const list = `export const place = defineFunction({ dependencies: { hooks: ["pubSettings.formatName"] } });`;
  const found = check({
    "src/services/pub-settings/export.ts": EXPORT.replaceAll("moyasar", "pubSettings"),
    "src/services/pub-settings/functions/greet.function.ts": list,
    "src/services/orders/functions/place.function.ts": list,
  });
  expect(at(found)).toEqual([
    "src/services/orders/functions/place.function.ts:1 RELKIT_DEPENDENCY_PRIVATE",
  ]);
});
