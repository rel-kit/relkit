/** Checks the cleaner that runs over each built `.md` twin. */
import { describe, expect, test } from "bun:test";
import { cleanMarkdownMirror } from "../scripts/build-markdown.js";

describe("cleanMarkdownMirror", () => {
  test("drops heading anchors and MDX comments outside code", () => {
    const input = "## Define a route [#define]\n\n{/* note */}\n\nText.\n";
    expect(cleanMarkdownMirror(input)).toBe("## Define a route\n\nText.\n");
  });

  test("drops the illustrative marker from a fence opening only", () => {
    const input = [
      '```ts illustrative="true" title="app.ts"',
      'const marker = "illustrative=\\"true\\"";',
      "```",
      "",
    ].join("\n");
    expect(cleanMarkdownMirror(input)).toBe(
      ['```ts title="app.ts"', 'const marker = "illustrative=\\"true\\"";', "```", ""].join("\n"),
    );
  });
});
