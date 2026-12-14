/**
 * `RELKIT_DEPENDENCY_UNUSED` and `RELKIT_HANDLE_IN_HANDLER`, read from handler syntax, and the levels
 * `check.dependencyUnused` and `check.handleInHandler` give them.
 */
import { describe, expect, test } from "bun:test";
import ts from "../../packages/cli/src/typescript-parser.ts";
import { handlerFindings } from "../../packages/cli/src/compiler/check-probes/handler-checks.ts";
import { applyCheckLevels } from "../../packages/cli/src/compiler/check-levels.ts";
import { defaultCheckLevels } from "../../packages/cli/src/compiler/config-loader-optional.ts";
import { dependencyMapDiagnostics } from "../../packages/cli/src/compiler/dependency-map-deprecation.ts";

const root = "/workspace/app";

/** The findings of one file. */
function findings(text: string, file = `${root}/src/services/orders/functions/place.function.ts`) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const authored = { source, imports: new Map<string, string>() };
  return handlerFindings(
    authored,
    { files: new Map([[file, authored]]), eventFunctions: false },
    root,
  );
}

const imports = `import { defineFunction, defineTask } from "relkit";\nimport { getRelkit } from "relkit";\n`;

describe("RELKIT_DEPENDENCY_UNUSED", () => {
  test("an unused entry warns at the entry; a used one does not", () => {
    const found = findings(`${imports}
export const place = defineFunction({
  dependencies: { cache: ["orders.prices", "orders.rates"], functions: ["billing"], databases: ["database"] },
  handler: async (input, context) => {
    await context.cache.orders.prices.get("a");
    await context.functions.billing.charge({});
    return context.database;
  },
});`);
    expect(found.map(({ code, message, line }) => ({ code, message, line }))).toEqual([
      {
        code: "RELKIT_DEPENDENCY_UNUSED",
        message:
          'The dependency "orders.rates" in cache is declared but its handler never uses it.',
        line: 5,
      },
    ]);
  });

  test("an entry read only in onBefore or onAfter is used", () => {
    expect(
      findings(`${imports}
export const place = defineFunction({
  dependencies: { cache: ["orders.prices"], databases: ["database"] },
  onBefore: async (input, context) => (await context.cache.orders.prices.get("a"), input),
  async onAfter(output, { database }) {
    await database.audit.insert(output);
    return output;
  },
  handler: async () => ({}),
});`),
    ).toEqual([]);
  });

  test("a hook written elsewhere may use any entry", () => {
    expect(
      findings(`${imports}
export const place = defineFunction({
  dependencies: { cache: ["orders.prices"] },
  onAfter: audit,
  handler: async () => ({}),
});`),
    ).toEqual([]);
  });

  test("a destructured context and a context handed on count their paths", () => {
    expect(
      findings(`${imports}
export const a = defineFunction({
  dependencies: { cache: ["orders.prices"] },
  handler: async (_, { cache }) => cache.orders.prices.get("a"),
});
export const b = defineTask({
  dependencies: { cache: ["orders.prices"] },
  handler: async (_, context) => helper(context),
});`),
    ).toEqual([]);
  });

  test('"off" silences it', () => {
    const found = findings(`${imports}
export const place = defineFunction({
  dependencies: { cache: ["orders.rates"] },
  handler: async () => 1,
});`);
    expect(found).toHaveLength(1);
    const levels = { ...defaultCheckLevels(undefined), dependencyUnused: "off" as const };
    expect(applyCheckLevels(found, { levels } as never)).toEqual([]);
  });
});

describe("RELKIT_HANDLE_IN_HANDLER", () => {
  test("getRelkit() in a function or task handler warns", () => {
    const found = findings(`${imports}
export const place = defineFunction({ handler: async () => (await getRelkit()).functions });
export const run = defineTask({ async handler() { return getRelkit(); } });`);
    expect(found.map(({ code }) => code)).toEqual([
      "RELKIT_HANDLE_IN_HANDLER",
      "RELKIT_HANDLE_IN_HANDLER",
    ]);
  });

  test("middleware, raw routes, server.onStart and scripts are not reported", () => {
    expect(
      findings(`${imports}
import { defineMiddleware, defineRawRoute } from "relkit/routes";
export const auth = defineMiddleware({ handler: async () => getRelkit() });
export const raw = defineRawRoute({ handler: async () => getRelkit() });
export const server = { onStart: async () => { await getRelkit(); } };
await getRelkit();`),
    ).toEqual([]);
  });
});

describe("RELKIT_DEPRECATED_DEPENDENCY_IMPORTS", () => {
  const extracted = (dependencies: Record<string, unknown>) =>
    [
      {
        descriptor: { kind: "function", id: "orders.place", metadata: { dependencies } },
        source: { file: "src/services/orders/functions/place.function.ts", line: 3, column: 1 },
      },
    ] as never;
  const prices = { ref: { kind: "cache", id: "orders.prices" } };

  test("a map warns once per definition with the lists that replace it and the guide", () => {
    const [found, ...rest] = dependencyMapDiagnostics(extracted({ cache: { prices } }));
    expect(rest).toEqual([]);
    expect(found).toMatchObject({
      code: "RELKIT_DEPRECATED_DEPENDENCY_IMPORTS",
      severity: "warning",
    });
    expect(found?.message).toContain('dependencies: { cache: ["orders.prices"] }');
    expect(found?.suggestion).toContain("guides/upgrade/relkit-1-3#dependencies-by-name");
    expect(dependencyMapDiagnostics(extracted({ cache: ["orders.prices"] }))).toEqual([]);
  });

  test('check.deprecated "error" makes it an error', () => {
    const found = dependencyMapDiagnostics(extracted({ cache: { prices } }));
    const levels = { ...defaultCheckLevels(undefined), deprecated: "error" as const };
    expect(applyCheckLevels(found, { levels } as never).map(({ severity }) => severity)).toEqual([
      "error",
    ]);
    expect(applyCheckLevels(found, undefined).map(({ severity }) => severity)).toEqual(["warning"]);
  });
});
