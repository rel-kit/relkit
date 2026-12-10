import { expect, test } from "bun:test";
import { typescriptFences, unverifiedCode } from "../lib/inline-code.js";

const fence = "```";

test("an unmarked ts or tsx fence is reported with its line", () => {
  const page = `Text\n\n${fence}ts title="a.ts"\nconst a = 1;\n${fence}\n\n${fence}tsx\n<A />\n${fence}\n`;
  expect(unverifiedCode(page).map(({ line, lang }) => [line, lang])).toEqual([
    [3, "ts"],
    [7, "tsx"],
  ]);
});

test("the illustrative attribute exempts a fence, whatever else the meta holds", () => {
  const page = [
    `${fence}ts illustrative="true"`,
    `${fence}`,
    `${fence}ts title="x.ts" illustrative="true"`,
    `${fence}`,
    `${fence}tsx illustrative="true" title="x"`,
    `${fence}`,
  ].join("\n");
  expect(typescriptFences(page).map(({ illustrative }) => illustrative)).toEqual([
    true,
    true,
    true,
  ]);
  expect(unverifiedCode(page)).toEqual([]);
});

test("a bare word, which Blume would show as the title, does not exempt a fence", () => {
  expect(unverifiedCode(`${fence}ts illustrative\nx\n${fence}\n`)).toHaveLength(1);
});

test("a word that only contains illustrative does not exempt a fence", () => {
  const page = `${fence}ts title="not-illustrative.ts"\nx\n${fence}\n`;
  expect(unverifiedCode(page)).toHaveLength(1);
});

test("an include, other languages and fenced examples inside a longer fence are not reported", () => {
  const include = `<include source="examples/a.ts" lang="ts">/_snippets/source/examples/a.ts</include>\n`;
  const shell = `${fence}sh\nbun run dev\n${fence}\n`;
  const nested = `\`\`\`\`md\n${fence}ts\nconst a = 1;\n${fence}\n\`\`\`\`\n`;
  expect(unverifiedCode(include + shell + nested)).toEqual([]);
});
