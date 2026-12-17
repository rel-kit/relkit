/**
 * The environment pass of an exported service (design D5): named reads are listed through each
 * handler kind's context position, and a computed read, `env` handed on whole, `process.env` and a
 * variable the package's `defineEnv` lacks are reported.
 */
import { describe, expect, test } from "bun:test";
import { exportEnvFindings } from "../../packages/cli/src/compiler/check-probes/export-env-checks.ts";
import { at, packageScope } from "./export-check-harness.ts";

const ENV = `import { defineEnv, envVar } from "relkit/config";
export const env = defineEnv({ MOYASAR_SECRET_KEY: envVar.secret(), MOYASAR_URL: envVar.url(), REGION: envVar.string() });`;
const EXPORT = `import { exportService } from "relkit/services";
import { moyasar } from "./service.js";
export default exportService(moyasar);`;

/** The findings and variables of a package whose `moyasar` service holds the given files. */
function check(files: Readonly<Record<string, string>>) {
  return exportEnvFindings(
    packageScope({
      "src/platform/env.ts": ENV,
      "src/services/moyasar/export.ts": EXPORT,
      ...Object.fromEntries(
        Object.entries(files).map(([path, text]) => [`src/services/moyasar/${path}`, text]),
      ),
    }),
  );
}

describe("exported service environment", () => {
  test("lists named and destructured reads in every handler kind", () => {
    const result = check({
      "functions/charge.function.ts": `import { defineFunction } from "relkit/functions";
export const charge = defineFunction({ handler: async (input, context) => {
  const key = context.env.MOYASAR_SECRET_KEY;
  const { MOYASAR_URL: url } = context.env;
  return context.env["REGION"];
} });`,
      "tasks/settle.task.ts": `import { defineTask } from "relkit/jobs";
export const settle = defineTask({ handler: async (_input, { env }) => env.REGION });`,
      "middleware/verify.middleware.ts": `import { defineMiddleware } from "relkit/routes";
export const verify = defineMiddleware({ handler: async (http, next, relkit) => {
  const e = relkit.env;
  void e.MOYASAR_SECRET_KEY;
  await next();
} });`,
      "events/paid.function.ts": `import { defineEventFunction } from "relkit/events";
export const onPaid = defineEventFunction({ event: "moyasar.paid", handler: async (_payload, ctx) => { void ctx.env.MOYASAR_URL; } });`,
    });
    expect(result.diagnostics).toEqual([]);
    expect([...result.variables.get("moyasar")!].sort()).toEqual([
      "MOYASAR_SECRET_KEY",
      "MOYASAR_URL",
      "REGION",
    ]);
  });

  test("reports a computed read, env handed on, process.env and an undeclared variable", () => {
    const result = check({
      "functions/charge.function.ts": `import { defineFunction } from "relkit/functions";
const name = "REGION";
export const charge = defineFunction({ handler: async (input, context) => {
  void context.env[name];
  helper(context.env);
  void process.env.MOYASAR_SECRET_KEY;
  audit(context);
  return context.env.MOYASAR_REGION;
} });`,
    });
    expect(at(result.diagnostics)).toEqual([
      "src/services/moyasar/functions/charge.function.ts:4 RELKIT_SERVICE_EXPORT_ENV_DYNAMIC",
      "src/services/moyasar/functions/charge.function.ts:5 RELKIT_SERVICE_EXPORT_ENV_DYNAMIC",
      "src/services/moyasar/functions/charge.function.ts:7 RELKIT_SERVICE_EXPORT_ENV_DYNAMIC",
      "src/services/moyasar/functions/charge.function.ts:8 RELKIT_SERVICE_EXPORT_ENV_UNDEFINED",
      "src/services/moyasar/functions/charge.function.ts:6 RELKIT_SERVICE_EXPORT_PROCESS_ENV",
    ]);
    expect(result.diagnostics[3]!.message).toContain("MOYASAR_REGION");
  });

  test("a service without export.ts is not read", () => {
    const result = exportEnvFindings(
      packageScope({
        "src/services/orders/functions/get.function.ts": `export const get = defineFunction({ handler: (i, c) => process.env.X });`,
      }),
    );
    expect(result.diagnostics).toEqual([]);
    expect(result.variables.size).toBe(0);
  });
});
