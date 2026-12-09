/** Checks the CLI reference: one index, one page per top-level command, the old anchors and the template. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getCliHelpModel } from "@relkit/cli/help";
import { legacyAnchors } from "../scripts/cli-legacy-anchors.js";
import { frontmatterValue } from "../lib/page-types.js";

const api = resolve(import.meta.dir, "../content/docs/api");
const model = getCliHelpModel("test");
const read = (path: string) => readFileSync(resolve(api, path), "utf8");
const sections = [
  "Synopsis",
  "Options",
  "Examples",
  "Exit codes and `--json` shape",
  "Related errors",
];

test("the index lists every top-level command and each has a reference page", () => {
  const index = read("cli.mdx");
  expect(model.commands).toHaveLength(18);
  expect(frontmatterValue(index, "type")).toBe("index");
  for (const { name } of model.commands) {
    expect(index).toContain(`](/docs/api/cli/${name})`);
    const page = read(`cli/${name}.mdx`);
    expect(frontmatterValue(page, "type")).toBe("reference");
    for (const heading of sections)
      expect(page, `${name}: ${heading}`).toContain(`\n## ${heading}\n`);
  }
});

test("no command page nests deeper than H3 and none is too large", () => {
  for (const { name } of model.commands) {
    const page = read(`cli/${name}.mdx`);
    expect(page, name).not.toMatch(/^####/mu);
    expect(page.length, name).toBeLessThan(50_000);
  }
});

test("every anchor of the old single page resolves on the index", () => {
  const index = read("cli.mdx");
  const old = [...legacyAnchors(model).values()].flat();
  expect(old.length).toBeGreaterThan(100);
  expect(old.filter((id) => !index.includes(`<a id="${id}"></a>`))).toEqual([]);
});

test("the index carries the version stamp", () => {
  expect(read("cli.mdx")).toContain("`@relkit/cli` version");
});
