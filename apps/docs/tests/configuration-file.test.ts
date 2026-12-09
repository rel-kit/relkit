/** Checks that the configuration file reference documents every key `defineApp` accepts. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineApp } from "relkit";
import { defineEnv } from "relkit/config";
import { configurationOptions } from "../scripts/generate-configuration.js";

const root = resolve(import.meta.dir, "../../..");
const page = readFileSync(
  resolve(import.meta.dir, "../content/docs/api/configuration-file.mdx"),
  "utf8",
);
const options = configurationOptions(root);

/** Whether the page has a table row for the option. */
const documents = (name: string) =>
  new RegExp(`^\\| \`${name.replaceAll(".", "\\.")}\` +\\|`, "mu").test(page);

/** Runs `defineApp` with one key and returns its error message, if any. */
function definitionError(key: string): string | undefined {
  try {
    defineApp({ env: defineEnv({}), [key]: undefined } as never);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

test("every key of the defineApp options type has a row on the committed page", () => {
  expect(options.length).toBeGreaterThan(10);
  for (const { name, children } of options) {
    expect(documents(name), name).toBe(true);
    for (const child of children) expect(documents(`${name}.${child.name}`), child.name).toBe(true);
  }
});

test("the page lists as current exactly the keys defineApp accepts", () => {
  for (const { name, removed } of options) {
    if (name === "env") continue;
    const error = definitionError(name);
    if (removed) expect(error, name).toBeDefined();
    else expect(error, name).toBeUndefined();
  }
  expect(definitionError("notAnOption")).toContain("Unknown defineApp option");
});

test("a key added to the options type without a docs entry fails the comparison", () => {
  const keys = [...options.map(({ name }) => name), "addedWithoutDocs"];
  expect(keys.filter((key) => !documents(key))).toEqual(["addedWithoutDocs"]);
});

test("every environment variable row names a source file that exists", () => {
  const rows = page.slice(page.indexOf("## Environment variables")).split("\n");
  const files = rows.flatMap((row) => [...row.matchAll(/`((?:packages|integrations)\/[^`]+)`/gu)]);
  expect(files.length).toBeGreaterThan(20);
  for (const [, file] of files)
    expect(() => readFileSync(resolve(root, file!)), file).not.toThrow();
});
