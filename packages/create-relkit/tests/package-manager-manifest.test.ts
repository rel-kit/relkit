/**
 * A created project carries only the install-script fields its package manager honours: npm
 * approves install scripts through `allowScripts`, pnpm through `pnpm-workspace.yaml`, and Bun needs
 * neither.
 */
import { afterEach, expect, test } from "bun:test";
import { cp, lstat, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { generateProject } from "../src/generate.js";
import { normalizeCreateOptions } from "../src/options.js";

const templateRoot = resolve(import.meta.dir, "../../../templates/default/v1");
const parents: string[] = [];
afterEach(async () => {
  for (const parent of parents.splice(0)) await rm(parent, { recursive: true, force: true });
});

/**
 * Creates a project for one manager from the minimal template.
 * @param manager - `--package-manager` value.
 * @returns Destination and parsed manifest.
 */
async function create(manager: "bun" | "npm" | "pnpm") {
  const parent = await mkdtemp(join(tmpdir(), "relkit-manager-manifest-"));
  parents.push(parent);
  const templates = join(parent, "templates");
  await cp(join(templateRoot, "minimal"), join(templates, "minimal"), { recursive: true });
  const result = await generateProject(
    normalizeCreateOptions(["app", "--package-manager", manager, "--no-install", "--no-git"]),
    { cwd: parent, templateRoot: templates, relkitExecutable: "relkit" },
  );
  const manifest = JSON.parse(await readFile(join(result.destination, "package.json"), "utf8"));
  return { root: result.destination, manifest };
}

/**
 * Reads a file when it exists.
 * @param path - Absolute path.
 * @returns Its text, or undefined.
 */
async function optional(path: string) {
  return lstat(path).then(
    () => readFile(path, "utf8"),
    () => undefined,
  );
}

test("npm projects get allowScripts and no patch declaration", async () => {
  const { root, manifest } = await create("npm");
  expect(manifest.allowScripts).toEqual({ esbuild: true });
  expect(manifest.patchedDependencies).toBeUndefined();
  expect(await optional(join(root, "pnpm-workspace.yaml"))).toBeUndefined();
});

test("pnpm projects approve esbuild in pnpm-workspace.yaml", async () => {
  const { root, manifest } = await create("pnpm");
  expect(manifest.allowScripts).toBeUndefined();
  expect(manifest.patchedDependencies).toBeUndefined();
  const workspace = await optional(join(root, "pnpm-workspace.yaml"));
  expect(workspace).toContain("allowBuilds:\n  esbuild: true\n");
  expect(workspace).not.toContain("patchedDependencies");
});

test("Bun projects declare neither patches nor a workspace file", async () => {
  const { root, manifest } = await create("bun");
  expect(manifest.allowScripts).toBeUndefined();
  expect(manifest.patchedDependencies).toBeUndefined();
  expect(await optional(join(root, "pnpm-workspace.yaml"))).toBeUndefined();
});
