/**
 * `RELKIT_DEPRECATED_ERROR_INSTANCES` (design D11): `new <listed error>(...)` and the `fail` helper in
 * a function, task or event-function handler, read from syntax, at the level of `check.deprecated`.
 */
import { describe, expect, test } from "bun:test";
import ts from "../../packages/cli/src/typescript-parser.ts";
import { errorInstanceFindings } from "../../packages/cli/src/compiler/check-probes/error-instance-checks.ts";
import { applyCheckLevels } from "../../packages/cli/src/compiler/check-levels.ts";
import { defaultCheckLevels } from "../../packages/cli/src/compiler/config-loader-optional.ts";

const root = "/workspace/app";

/** The findings of one file. */
function findings(text: string, file = `${root}/src/services/orders/functions/get.function.ts`) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const authored = { source, imports: new Map<string, string>() };
  return errorInstanceFindings(
    authored,
    { files: new Map([[file, authored]]), eventFunctions: false },
    root,
  );
}

const imports = `import { defineFunction, defineTask, defineEventFunction, fail as raise } from "relkit";
import { orderNotFound } from "../errors/order-not-found.error.js";
import * as errors from "../errors/index.js";
`;

describe("RELKIT_DEPRECATED_ERROR_INSTANCES", () => {
  test("`new` of a listed error and the `fail` helper warn once per place, naming context.fail", () => {
    const found = findings(`${imports}
export const get = defineFunction({
  errors: [orderNotFound, errors.declined],
  handler: async (input) => {
    if (input.a) throw new orderNotFound({ orderId: input.id });
    if (input.b) return new errors.declined({});
    return raise(orderNotFound, { orderId: input.id });
  },
});
export const run = defineTask({ errors: [orderNotFound], async handler() { return new orderNotFound({}); } });
export const on = defineEventFunction({ errors: [orderNotFound], handler: async () => { throw new orderNotFound({}); } });`);
    expect(found.map(({ code, line }) => ({ code, line }))).toEqual([
      { code: "RELKIT_DEPRECATED_ERROR_INSTANCES", line: 8 },
      { code: "RELKIT_DEPRECATED_ERROR_INSTANCES", line: 9 },
      { code: "RELKIT_DEPRECATED_ERROR_INSTANCES", line: 10 },
      { code: "RELKIT_DEPRECATED_ERROR_INSTANCES", line: 13 },
      { code: "RELKIT_DEPRECATED_ERROR_INSTANCES", line: 14 },
    ]);
    for (const finding of found) {
      expect(finding.severity).toBe("warning");
      expect(finding.message).toContain("context.fail");
      expect(finding.suggestion).toContain("guides/upgrade/relkit-1-3#context-fail");
    }
  });

  test("context.fail, an unlisted class and code outside handlers are not reported", () => {
    expect(
      findings(`${imports}
export const get = defineFunction({
  errors: ["orders.notFound"],
  handler: async (input, context) => {
    const at = new Date();
    if (input.a) return context.fail("orders.notFound", { orderId: String(at) });
    return {};
  },
});
export const helper = () => new orderNotFound({});`),
    ).toEqual([]);
  });

  test('check.deprecated "error" makes it an error, and "off" drops it', () => {
    const found = findings(`${imports}
export const get = defineFunction({ errors: [orderNotFound], handler: async () => new orderNotFound({}) });`);
    const levels = (deprecated: "error" | "off") => ({
      levels: { ...defaultCheckLevels(undefined), deprecated },
    });
    expect(applyCheckLevels(found, levels("error") as never).map((d) => d.severity)).toEqual([
      "error",
    ]);
    expect(applyCheckLevels(found, levels("off") as never)).toEqual([]);
    expect(applyCheckLevels(found, undefined).map((d) => d.severity)).toEqual(["warning"]);
  });
});
