/** Words a descriptor's export cannot take: TypeScript's reserved words, and `eval` and `arguments`. */
import { expect, test } from "bun:test";
import { RESERVED_WORDS } from "../../src/rename/reserved-words.js";

test("strict mode's `eval` and `arguments` are reserved with the keywords", () => {
  for (const word of ["delete", "eval", "arguments"]) expect(RESERVED_WORDS.has(word)).toBe(true);
  expect(RESERVED_WORDS.has("deleteOrder")).toBe(false);
});
