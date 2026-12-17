import { describe, expect, test } from "bun:test";
import { prefilterSources } from "../../packages/cli/src/compiler/discovery/ast-prefilter.ts";

describe("AST discovery prefilter", () => {
  test("finds syntax candidates without evaluating ordinary source", () => {
    const marker = "__relkit_ast_prefilter_evaluated__";
    delete (globalThis as Record<string, unknown>)[marker];
    const result = prefilterSources([
      {
        fileName: "src/helper.ts",
        text: `globalThis.${marker} = true; throw new Error("must not run"); export const join = String;`,
      },
      {
        fileName: "src/orders.function.ts",
        text: `import { defineFunction } from "relkit/functions";
          export default defineFunction({ id: "orders.create", handler: async () => ({}) });`,
      },
      {
        fileName: "src/orders.barrel.ts",
        text: `export { default } from "./orders.function.ts";`,
      },
      {
        fileName: "src/orders.tool.ts",
        text: `const target = getOrder; export default target.asTool({ name: "orders" });`,
      },
      {
        fileName: "src/brand.ts",
        text: `const brand = Symbol.for("relkit.descriptor"); export const isDescriptor = (value: object) => value[brand];`,
      },
      {
        fileName: "src/ignored.test.ts",
        text: `import { defineFunction } from "relkit/functions"; throw new Error("must not run"); export default defineFunction({});`,
      },
      {
        fileName: "src/a/__fixtures__/ignored.ts",
        text: `import { defineRoute } from "relkit/routes"; throw new Error("must not run"); export default defineRoute({});`,
      },
    ]);

    expect(result.candidates.map((candidate) => candidate.fileName)).toEqual([
      "src/brand.ts",
      "src/orders.barrel.ts",
      "src/orders.function.ts",
      "src/orders.tool.ts",
    ]);
    const functionCandidate = result.candidates.find(
      (candidate) => candidate.fileName === "src/orders.function.ts",
    );
    expect(functionCandidate).toMatchObject({
      imports: ["relkit/functions"],
      factories: ["defineFunction"],
      defaultExports: ["default"],
      facts: {
        factoryBindings: [
          expect.objectContaining({
            factory: "defineFunction",
            id: "explicit",
          }),
        ],
      },
      brandAccess: false,
      indicators: ["relkit-import", "factory", "default-export"],
    });
    expect(
      result.candidates.find((candidate) => candidate.fileName === "src/brand.ts"),
    ).toMatchObject({ brandAccess: true, indicators: ["brand-access"] });
    expect(
      result.candidates.find((candidate) => candidate.fileName === "src/orders.barrel.ts"),
    ).toMatchObject({
      defaultExports: ["default"],
      indicators: ["default-export", "re-export"],
      reExports: [
        { moduleSpecifier: "./orders.function.ts", names: ["default"], exportAll: false },
      ],
    });
    expect(
      result.candidates.find((candidate) => candidate.fileName === "src/orders.tool.ts"),
    ).toMatchObject({
      factories: ["asTool"],
      facts: {
        factoryBindings: [expect.objectContaining({ factory: "asTool", kind: "tool" })],
      },
      indicators: ["factory", "default-export"],
    });
    expect(result.skipped).toEqual([
      { fileName: "src/a/__fixtures__/ignored.ts", reason: "excluded" },
      { fileName: "src/helper.ts", reason: "no-candidate-indicator" },
      { fileName: "src/ignored.test.ts", reason: "excluded" },
    ]);
    expect((globalThis as Record<string, unknown>)[marker]).toBeUndefined();
  });

  test("ignores type-only RelKit references and uses default exclusions", () => {
    const result = prefilterSources([
      {
        fileName: "src/types.ts",
        text: `import type { FunctionRef } from "relkit/functions"; export type { FunctionRef };`,
      },
      {
        fileName: "src/fixture.test.ts",
        text: `export default { shouldNotBeEvaluated: true };`,
      },
      {
        fileName: "src/__fixtures__/fixture.ts",
        text: `export default { shouldNotBeEvaluated: true };`,
      },
    ]);

    expect(result.candidates).toEqual([]);
    expect(result.skipped).toEqual([
      { fileName: "src/__fixtures__/fixture.ts", reason: "excluded" },
      { fileName: "src/fixture.test.ts", reason: "excluded" },
      { fileName: "src/types.ts", reason: "no-candidate-indicator" },
    ]);
  });

  test("records community integration imports beside first-party ones", () => {
    const result = prefilterSources([
      {
        fileName: "relkit.config.ts",
        text: `import { defineApp } from "relkit/config";
          import { starterCache } from "relkit-provider-starter";
          import { queue } from "@acme/relkit-queue/authoring";
          import { z } from "zod";
          import { helper } from "relkitty";
          export default defineApp({ cache: { memory: starterCache() } });`,
      },
    ]);
    expect([...result.candidates[0]!.imports].sort()).toEqual([
      "@acme/relkit-queue/authoring",
      "relkit-provider-starter",
      "relkit/config",
    ]);
  });
});

describe("exported services", () => {
  test("export.ts is a candidate through exportService", () => {
    const result = prefilterSources([
      {
        fileName: "src/services/moyasar/export.ts",
        text: `import { exportService } from "relkit/services";
          import { moyasar } from "./service.js";
          export default exportService(moyasar);`,
      },
    ]);
    expect(result.candidates.map((candidate) => candidate.factories)).toEqual([["exportService"]]);
  });
});
