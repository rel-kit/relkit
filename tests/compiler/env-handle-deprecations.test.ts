/**
 * `RELKIT_DEPRECATED_ENV_BUILDER` and `RELKIT_DEPRECATED_HANDLE_KEYS` (design D13, D14, D17): `relkit
 * check` reads an import of `env` and a handle read by stored ID from syntax, and reports each place
 * once at the level of `check.deprecated`. Both forms keep working.
 */
import { describe, expect, test } from "bun:test";
import ts from "../../packages/cli/src/typescript-parser.ts";
import { envBuilderFindings } from "../../packages/cli/src/compiler/check-probes/env-builder-deprecation.ts";
import { handleKeyFindings } from "../../packages/cli/src/compiler/check-probes/handle-key-deprecation.ts";
import { applyCheckLevels } from "../../packages/cli/src/compiler/check-levels.ts";
import { defaultCheckLevels } from "../../packages/cli/src/compiler/config-loader-optional.ts";

const root = "/workspace/app";

/** The findings of both rules in one file. */
function findings(text: string, file = `${root}/src/platform/env.ts`) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const authored = { source, imports: new Map<string, string>() };
  return [...envBuilderFindings(authored, root), ...handleKeyFindings(authored, root)];
}

const at = (found: ReturnType<typeof findings>) => found.map(({ code, line }) => `${line} ${code}`);

describe("RELKIT_DEPRECATED_ENV_BUILDER", () => {
  test("an env import from relkit/config or relkit warns once, naming envVar", () => {
    const found = findings(`import { defineEnv, env } from "relkit/config";
import { env as builder } from "relkit";
export const appEnv = defineEnv({ DATABASE_URL: env.string(), REDIS_URL: builder.string() });`);
    expect(at(found)).toEqual([
      "1 RELKIT_DEPRECATED_ENV_BUILDER",
      "2 RELKIT_DEPRECATED_ENV_BUILDER",
    ]);
    for (const finding of found) {
      expect(finding.severity).toBe("warning");
      expect(finding.message).toContain("envVar");
      expect(finding.suggestion).toContain("guides/upgrade/relkit-1-3#env-var");
    }
  });

  test("a configuration using envVar and env warns once, for env", () => {
    expect(
      at(
        findings(`import { defineEnv, env, envVar } from "relkit/config";
export const appEnv = defineEnv({ DATABASE_URL: envVar.string(), REDIS_URL: env.string() });`),
      ),
    ).toEqual(["1 RELKIT_DEPRECATED_ENV_BUILDER"]);
  });

  test("envVar, type imports and other modules are not reported", () => {
    expect(
      findings(`import { defineEnv, envVar } from "relkit/config";
import type { env as types } from "relkit/config";
import { env } from "./helpers.js";
export const mode = process.env.MODE ?? env.mode;`),
    ).toEqual([]);
  });
});

describe("RELKIT_DEPRECATED_HANDLE_KEYS", () => {
  test("each read by stored ID warns once, naming the nested path", () => {
    const found = findings(
      `import { getRelkit } from "relkit";
const relkit = getRelkit();
await relkit.agents["orders.order-support"]({ message: "hi" });
await getRelkit().cache["orders.prices"].get({ sku });
await relkit.as(session).buckets?.["media.assets"]?.put(key, body);`,
      `${root}/scripts/seed.ts`,
    );
    expect(at(found)).toEqual([3, 4, 5].map((line) => `${line} RELKIT_DEPRECATED_HANDLE_KEYS`));
    expect(found[0]!.message).toContain(".agents.orders.orderSupport");
    expect(found[0]!.suggestion).toContain("guides/upgrade/relkit-1-3#handle-paths");
  });

  test("reads on a receiver that is not the handle are not reported", () => {
    expect(
      findings(`import { getRelkit } from "relkit";
lru.cache["config.json"];
context.cache["orders.prices"];
const relkit = makeClient();
relkit.cache["orders.prices"];`),
    ).toEqual([]);
  });

  test("nested paths, keys with no nested path and other properties are not reported", () => {
    expect(
      findings(`import { getRelkit } from "relkit";
const relkit = getRelkit();
relkit.cache.orders.prices;
relkit.cache["prices"];
relkit.cache[key];
relkit.functions["orders.price"];`),
    ).toEqual([]);
  });

  test('check.deprecated "error" makes both errors, and "off" drops them', () => {
    const found = findings(`import { env } from "relkit/config";
import { getRelkit } from "relkit";
getRelkit().cache["orders.prices"];`);
    const levels = (deprecated: "error" | "off") => ({
      levels: { ...defaultCheckLevels(undefined), deprecated },
    });
    expect(applyCheckLevels(found, levels("error") as never).map((d) => d.severity)).toEqual([
      "error",
      "error",
    ]);
    expect(applyCheckLevels(found, levels("off") as never)).toEqual([]);
  });
});
