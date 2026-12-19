/**
 * `RELKIT_HANDLE_UNDECLARED`, read from the syntax of middleware (owned middleware included) and raw
 * route handlers, at the level
 * of `check.handleOutsideStartup`: off by default, a warning at "warn". `server.onStart`, scripts and
 * function handlers are never reported by this rule.
 */
import { describe, expect, test } from "bun:test";
import ts from "../../packages/cli/src/typescript-parser.ts";
import { handleOutsideFindings } from "../../packages/cli/src/compiler/check-probes/handle-outside-checks.ts";
import { applyCheckLevels } from "../../packages/cli/src/compiler/check-levels.ts";
import {
  defaultCheckLevels,
  type LoadedCheckConfig,
} from "../../packages/cli/src/compiler/config-loader-optional.ts";

const root = "/workspace/app";

/** The findings of one file. */
function findings(text: string, file = `${root}/src/routes/orders/route.ts`) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const authored = { source, imports: new Map<string, string>() };
  return handleOutsideFindings(
    authored,
    { files: new Map([[file, authored]]), eventFunctions: false },
    root,
  );
}

/** The findings at a level of `check.handleOutsideStartup`. */
function at(level: "off" | "warn" | undefined, text: string, file?: string) {
  const check =
    level === undefined
      ? undefined
      : ({
          levels: { ...defaultCheckLevels(), handleOutsideStartup: level },
        } as LoadedCheckConfig);
  return applyCheckLevels(findings(text, file), check).map(({ code, severity, line }) => ({
    code,
    severity,
    line,
  }));
}

const imports = `import { getRelkit } from "relkit";\nimport { defineMiddleware, defineRoute, defineRoutes } from "relkit/routes";\n`;
const middleware = `${imports}
export default defineMiddleware("/orders/*", async (context, next) => {
  await getRelkit().functions.orders.authorizeOrder({});
  await next();
});
export const typed = defineMiddleware("/orders/*", {
  provides: tenant,
  handler: async (context, next) => (getRelkit(), next()),
});`;
const routes = `${imports}
export const POST = defineRoute({ handler: async () => (await getRelkit().jobs.orders.exportOrders.trigger({}), new Response()) });
export const routes = defineRoutes({
  GET: "orders.getOrder",
  PUT: { handler: async () => (getRelkit(), new Response()) },
});`;

describe("RELKIT_HANDLE_UNDECLARED", () => {
  test("is off by default", () => {
    expect(defaultCheckLevels().handleOutsideStartup).toBe("off");
    expect(at(undefined, middleware)).toEqual([]);
    expect(at("off", routes)).toEqual([]);
  });

  test('warns at "warn" in middleware, both forms', () => {
    expect(at("warn", middleware)).toEqual([
      { code: "RELKIT_HANDLE_UNDECLARED", severity: "warning", line: 5 },
      { code: "RELKIT_HANDLE_UNDECLARED", severity: "warning", line: 10 },
    ]);
    expect(findings(middleware)[0]?.suggestion).toContain("dependencies");
  });

  test('warns at "warn" in owned middleware, which has no path', () => {
    const owned = `${imports}
export const track = defineMiddleware({
  handler: async (context, next) => (getRelkit(), next()),
});`;
    expect(
      at("warn", owned, `${root}/src/services/posthog/middleware/track.middleware.ts`),
    ).toEqual([{ code: "RELKIT_HANDLE_UNDECLARED", severity: "warning", line: 5 }]);
  });

  test('warns at "warn" in raw routes, one by one and in a route map', () => {
    expect(at("warn", routes)).toEqual([
      { code: "RELKIT_HANDLE_UNDECLARED", severity: "warning", line: 4 },
      { code: "RELKIT_HANDLE_UNDECLARED", severity: "warning", line: 7 },
    ]);
  });

  test("server.onStart, scripts and function handlers are never reported", () => {
    const config = `import { getRelkit } from "relkit";
import { defineApp } from "relkit/app";
export default defineApp({ server: { onStart: async () => { await getRelkit().functions.orders.warm({}); } } });`;
    const script = `import { getRelkit } from "relkit";\nawait getRelkit().functions.orders.warm({});`;
    const fn = `import { defineFunction, getRelkit } from "relkit";
export const f = defineFunction({ handler: async () => getRelkit() });`;
    expect(at("warn", config, `${root}/relkit.config.ts`)).toEqual([]);
    expect(at("warn", script, `${root}/scripts/warm.ts`)).toEqual([]);
    expect(at("warn", fn, `${root}/src/services/orders/functions/f.function.ts`)).toEqual([]);
  });
});
