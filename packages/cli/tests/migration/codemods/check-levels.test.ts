/** Fixture test for the `check-levels` rule: the earlier boolean becomes the level it behaves as. */
import { expect, test } from "bun:test";
import { checkLevelsRule } from "../../../src/migration/code-rules/check-levels.js";
import { expectFixture } from "./fixture.js";

test("check-levels rewrites true to warn and false to off, leaving levels alone", () => {
  expect(expectFixture(checkLevelsRule, "boolean", "relkit.config.ts").findings).toEqual([]);
});
