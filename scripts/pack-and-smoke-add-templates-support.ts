/** Helpers of `pack-and-smoke-add-templates.ts`: file reads, snapshots and expected failures. */
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

/** Runs one command in a project, against the packed registry unless another is given. */
export type Step = (
  label: string,
  args: string[],
  cwd: string,
  registry?: string,
) => Promise<string>;

/**
 * Reads a project file.
 * @param app - Project root.
 * @param path - Project-relative path.
 * @returns Its text.
 */
export function read(app: string, path: string): Promise<string> {
  return readFile(join(app, path), "utf8");
}

/**
 * Joins the text of some project files, a missing one as empty, to compare before and after.
 * @param app - Project root.
 * @param paths - Project-relative paths.
 * @returns One string.
 */
export async function snapshot(app: string, paths: readonly string[]): Promise<string> {
  const texts = await Promise.all(paths.map((path) => read(app, path).catch(() => "")));
  return texts.join("\n\u0000\n");
}

/**
 * Runs a command that must fail and checks its output.
 * @param step - Runs one command.
 * @param label - What the command is.
 * @param args - Its arguments.
 * @param cwd - The project.
 * @param expected - Text the failure output contains.
 * @param registry - Another registry, such as an unreachable one.
 * @returns The failure output.
 */
export async function expectFailure(
  step: Step,
  label: string,
  args: string[],
  cwd: string,
  expected: string,
  registry?: string,
): Promise<string> {
  const output = await step(label, args, cwd, registry).then(
    () => undefined,
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
  if (output === undefined) throw new Error(`${label} succeeded; it must fail.`);
  if (!output.includes(expected))
    throw new Error(`${label} failed without "${expected}":\n${output}`);
  console.log(`passed: ${label} failed as expected`);
  return output;
}

/**
 * Checks a created project: no `jsx`, no `.tsx` pattern and none of the three engines installed.
 * The fullstack template's web app installs React for itself.
 * @param template - The template it was created from.
 * @param app - The project.
 */
export async function assertNoEngine(template: string, app: string): Promise<void> {
  const tsconfig = await read(app, "tsconfig.json");
  if (tsconfig.includes('"jsx"') || tsconfig.includes(".tsx"))
    throw new Error(`The ${template} project's tsconfig.json has jsx or a .tsx pattern.`);
  const installed = new Set(await readdir(join(app, "node_modules")));
  for (const engine of [
    "react-email",
    "takumi-pdf",
    ...(template === "fullstack" ? [] : ["react"]),
  ])
    if (installed.has(engine)) throw new Error(`The ${template} project installed ${engine}.`);
}
