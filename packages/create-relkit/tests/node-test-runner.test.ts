/**
 * npm and pnpm projects run their tests with Vitest on Node, Bun projects keep `bun test`: checks
 * the exact rewrite of the scripts, devDependencies, tsconfig `types` and every test file's import
 * for each template, at the build catalog's Vitest and `@types/node` versions.
 */
import { afterEach, expect, test } from "bun:test";
import { cp, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildCatalogDependency } from "../src/build-catalog.js";
import { generateProject } from "../src/generate.js";
import { normalizeCreateOptions } from "../src/options.js";
import { NODE_VITEST_CONFIG, nodeTestManifest, nodeTestSource } from "../src/node-test-runner.js";

const workspace = resolve(import.meta.dir, "../../..");
/**
 * Writes a Vitest import specifier without spelling one out: `scripts/test-packages.ts` runs a file
 * under Vitest when its text imports from Vitest, and this file runs under `bun test`.
 * @param quote - Quote character around the module name.
 * @returns The `from` clause of a Vitest import.
 */
const fromVitest = (quote = '"') => `from ${quote}vitest${quote}`;
const templateRoot = join(workspace, "templates/default/v1");
const TEMPLATES = ["minimal", "api", "agent", "fullstack", "tasks"] as const;
const VITEST = buildCatalogDependency("vitest");
const NODE_TYPES = buildCatalogDependency("@types/node");
const parents: string[] = [];
afterEach(async () => {
  for (const parent of parents.splice(0)) await rm(parent, { recursive: true, force: true });
});

/**
 * Creates a project from one template without installing it.
 * @param template - Template name.
 * @param manager - `--package-manager` value.
 * @returns The project root.
 */
async function create(template: string, manager: "bun" | "npm" | "pnpm"): Promise<string> {
  const parent = await mkdtemp(join(tmpdir(), "relkit-node-tests-"));
  parents.push(parent);
  const templates = join(parent, "templates");
  await cp(join(templateRoot, template), join(templates, template), { recursive: true });
  const options = ["app", "--template", template, "--package-manager", manager];
  const result = await generateProject(
    normalizeCreateOptions([...options, "--no-install", "--no-git"]),
    { cwd: parent, templateRoot: templates, relkitExecutable: "relkit" },
  );
  return result.destination;
}

/** @param path - JSON file. @returns Its parsed value. */
async function json(path: string) {
  return JSON.parse(await readFile(path, "utf8"));
}

/** @param root - Project or template root. @returns `tests/**\/*.test.ts`, relative and sorted. */
async function testFiles(root: string): Promise<string[]> {
  const entries = await readdir(join(root, "tests"), { recursive: true });
  return entries.filter((path) => path.endsWith(".test.ts")).sort();
}

for (const template of TEMPLATES)
  test(`npm ${template} project runs its tests with Vitest`, async () => {
    const root = await create(template, "npm");
    const source = join(templateRoot, template);
    const before = await json(join(source, "package.json"));
    const after = await json(join(root, "package.json"));
    const scripts = Object.fromEntries(
      Object.entries(before.scripts as Record<string, string>).map(([name, command]) => [
        name,
        command.replace(/^bun test/, "vitest run"),
      ]),
    );
    expect(after.scripts).toEqual(scripts);
    for (const [name, command] of Object.entries(after.scripts as Record<string, string>))
      if (name === "test" || name.startsWith("test:")) expect(command).not.toContain("bun");
    const { "@types/bun": bunTypes, ...kept } = before.devDependencies;
    expect(bunTypes).toBeDefined();
    expect(after.devDependencies).toEqual({
      ...kept,
      "@types/node": NODE_TYPES,
      vitest: VITEST,
    });
    expect(Object.keys(after.devDependencies)).toEqual(Object.keys(after.devDependencies).sort());
    expect(after.dependencies).toEqual(before.dependencies);
    expect(after.overrides).toEqual({ vitest: VITEST });
    // The template's fields keep their order; the field the user agent cannot name is left out.
    expect(Object.keys(after)).toEqual([
      ...Object.keys(before).filter((field) => field !== "packageManager"),
      "overrides",
      "allowScripts",
    ]);
    expect((await json(join(root, "tsconfig.json"))).compilerOptions.types).toEqual(["node"]);
    expect(await readFile(join(root, "vitest.config.ts"), "utf8")).toBe(NODE_VITEST_CONFIG);
    const files = await testFiles(root);
    expect(files).toEqual(await testFiles(source));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const original = await readFile(join(source, "tests", file), "utf8");
      expect(await readFile(join(root, "tests", file), "utf8")).toBe(
        original.replace('from "bun:test";', `${fromVitest()};`),
      );
    }
  });

test("pnpm projects get the same Vitest setup", async () => {
  const root = await create("api", "pnpm");
  const manifest = await json(join(root, "package.json"));
  expect(manifest.scripts.test).toBe("vitest run");
  expect(manifest.devDependencies.vitest).toBe(VITEST);
  expect(manifest.devDependencies["@types/bun"]).toBeUndefined();
  expect(manifest.overrides).toBeUndefined();
  expect(await readFile(join(root, "vitest.config.ts"), "utf8")).toBe(NODE_VITEST_CONFIG);
});

test("Bun projects keep bun test and the template test files", async () => {
  const root = await create("minimal", "bun");
  const source = join(templateRoot, "minimal");
  const manifest = await json(join(root, "package.json"));
  expect(manifest.scripts).toEqual((await json(join(source, "package.json"))).scripts);
  expect(manifest.devDependencies.vitest).toBeUndefined();
  expect(await readdir(root)).not.toContain("vitest.config.ts");
  expect(await readFile(join(root, "tsconfig.json"), "utf8")).toBe(
    await readFile(join(source, "tsconfig.json"), "utf8"),
  );
  for (const file of await testFiles(source))
    expect(await readFile(join(root, "tests", file), "utf8")).toBe(
      await readFile(join(source, "tests", file), "utf8"),
    );
});

test("the testing page shows the import a Node project's test file gets", async () => {
  const page = await readFile(
    join(workspace, "apps/docs/content/docs/operate/testing.mdx"),
    "utf8",
  );
  const shown = page.match(
    /```ts title="tests\/unit\/orders\.function\.test\.ts"[^\n]*\n(.*)\n```/,
  );
  const template = await readFile(
    join(templateRoot, "api/tests/unit/orders.function.test.ts"),
    "utf8",
  );
  const imported = template.split("\n").find((line) => line.endsWith('from "bun:test";'));
  expect(shown?.[1]).toBe(nodeTestSource(`${imported}\n`)?.trimEnd());
});

test("refuses test files and manifests it cannot convert", () => {
  const once = 'import { expect, test } from "bun:test";\n';
  expect(nodeTestSource(once)).toBe(`import { expect, test } ${fromVitest()};\n`);
  expect(nodeTestSource(`import { test } ${fromVitest("'")};\n`)).toBeUndefined();
  expect(nodeTestSource(once + once)).toBeUndefined();
  expect(nodeTestSource(`${once}import { $ } from "bun";\n`)).toBeUndefined();
  expect(
    nodeTestManifest({ scripts: { test: "jest" }, devDependencies: {} }, "npm"),
  ).toBeUndefined();
  expect(
    nodeTestManifest(
      { scripts: { test: "bun test" }, devDependencies: { typescript: "5" } },
      "npm",
    ),
  ).toBeUndefined();
});
