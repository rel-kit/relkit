/** Fixture tests for the `provider-categories` rule: a flat `providers` map moves into categories,
 * each entry under the key it has; what cannot be told is left with a finding. */
import { expect, test } from "bun:test";
import { providerCategoriesRule } from "../../../src/migration/code-rules/provider-categories.js";
import { expectFixture } from "./fixture.js";

test("commerce's flat map moves into jobs and email, keeping its keys", () => {
  expect(expectFixture(providerCategoriesRule, "commerce", "relkit.config.ts").findings).toEqual(
    [],
  );
});

test("a multi-line map keeps its comments, aliases and quoted keys, and follows a local constant", () => {
  expect(expectFixture(providerCategoriesRule, "multiline", "relkit.config.ts").findings).toEqual(
    [],
  );
});

test("an entry whose category is not known leaves the map with a finding", () => {
  const { findings } = expectFixture(providerCategoriesRule, "unknown", "relkit.config.ts");
  expect(findings).toEqual([
    {
      file: "relkit.config.ts",
      line: 7,
      rule: "provider-categories",
      message:
        "the category of providers.gpt is not known (ai, jobs, email or push); move its entries into ai, jobs, email and push by hand, keeping each key.",
    },
  ]);
});

test("the category form is left as it is", () => {
  expect(expectFixture(providerCategoriesRule, "categories", "relkit.config.ts").findings).toEqual(
    [],
  );
});
