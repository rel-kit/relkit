/**
 * Shared setup of the import tests: the fixture package built with `relkit build`, installed into a
 * copy of the importing application as `@acme/moyasar`, and `relkit dev --prepare` run on the copy.
 */
import { mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { runCli } from "../../packages/cli/src/main.ts";
import { copyProject } from "../fixtures/cli/commands-core-fixture.ts";
import { build, project, TSCONFIG } from "../compiler/library-build-fixture.ts";

/** Builds the fixture package, after `prepare` changes its copy, and returns its root. */
export async function builtPackage(
  fixture = "import-package",
  prepare?: (root: string) => Promise<void>,
): Promise<string> {
  const root = await project(fixture);
  await prepare?.(root);
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as object;
  const exports = { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } };
  await writeFile(join(root, "package.json"), JSON.stringify({ ...manifest, exports }, null, 2));
  const built = await build(root);
  if (built.code !== 0) throw new Error(`The fixture package did not build:\n${built.output}`);
  return root;
}

/** Copies an application and installs a built package in it as `@acme/moyasar`. */
export async function importingApp(packageRoot: string, fixture = "import-app"): Promise<string> {
  const root = await copyProject(`tests/compiler/fixtures/${fixture}`);
  await mkdir(join(root, "node_modules", "@acme"), { recursive: true });
  await symlink(packageRoot, join(root, "node_modules", "@acme", "moyasar"), "dir");
  return root;
}

/** Runs a CLI command on a project and returns its exit status and output. */
export async function cli(root: string, ...args: string[]) {
  const output: string[] = [];
  const code = await runCli([...args, "--project-root", root], {
    io: { stdout: (line) => output.push(line), stderr: (line) => output.push(line) },
    installSignalHandlers: false,
  });
  return { code, output: output.join("\n") };
}

/** Imports a module of a project copy. */
export function load<T>(root: string, path: string): Promise<T> {
  return import(pathToFileURL(join(root, path)).href) as Promise<T>;
}

/**
 * Type-checks a prepared application with the workspace compiler: its sources, its generated registry
 * and the given files.
 */
export async function typecheck(
  root: string,
  ...files: string[]
): Promise<{ readonly code: number; readonly output: string }> {
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({
      ...TSCONFIG,
      include: [...TSCONFIG.include, ".relkit/generated/context-registry.d.ts", ...files],
    }),
  );
  const compiler = join(import.meta.dir, "../../node_modules/typescript/bin/tsc");
  const child = Bun.spawn(
    [process.execPath, compiler, "-p", "tsconfig.json", "--pretty", "false"],
    { cwd: root, stdout: "pipe", stderr: "pipe" },
  );
  const output = await new Response(child.stdout).text();
  return { code: await child.exited, output };
}
