/**
 * The parts of `context-registry.d.ts` an exported service adds (design D6, D7, Labs): `props` on the
 * handler context, typed from `src/services/<name>/props.ts`, and `Relkit.Names.Hooks`, one entry per
 * `src/services/<name>/hooks/<word>.hook.ts`. Both are read from those modules and never from the
 * service, whose handlers read this context: a type taken through `export.ts` would be a cycle. The
 * scan is a directory listing of the service folders, run only when the registry is generated, which is
 * after the check cache has missed; a project without an `export.ts` adds nothing.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { camelCaseSegment } from "relkit/contracts";
import { importPath } from "./context-registry-paths.js";

/** What the exported services of a project add to the registry. */
export interface ExportRegistry {
  /** The `props` field of `ApplicationContextRegistry`, when an export has a `props.ts`. */
  readonly props: readonly string[];
  /** A `namespace Names { interface Hooks … }` block; empty without hooks. */
  readonly hooks: readonly string[];
}

/**
 * Reads the exported services of a project from its service folders.
 * @param root - Absolute project root.
 * @param output - Absolute directory of the generated registry.
 * @returns The lines to add; none in a project without an `export.ts`.
 */
export function exportRegistry(root: string, output: string): ExportRegistry {
  const services = join(root, "src", "services");
  if (!existsSync(services)) return { props: [], hooks: [] };
  const props: string[] = [];
  const hooks: string[] = [];
  for (const name of readdirSync(services).sort()) {
    const folder = join(services, name);
    if (!existsSync(join(folder, "export.ts"))) continue;
    if (existsSync(join(folder, "props.ts")))
      props.push(
        `typeof import(${JSON.stringify(importPath(output, root, join(folder, "props.ts")))}).props`,
      );
    hooks.push(...hookLines(camelCaseSegment(name), { folder, output, root }));
  }
  return {
    // A handler's type cannot know its service, so a package with several exports gets every one's
    // props, and every handler of the project sees the field.
    props:
      props.length === 0
        ? []
        : [
            `    readonly props: import("relkit/services").ExportPropsOutput<${props.join(" & ")}>;`,
          ],
    hooks:
      hooks.length === 0
        ? []
        : ["    namespace Names {", "      interface Hooks {", ...hooks, "      }", "    }"],
  };
}

/** One registry line per hook file of a service, named `<service>.<word>`. */
function hookLines(
  service: string,
  paths: { readonly folder: string; readonly output: string; readonly root: string },
): readonly string[] {
  const { folder, output, root } = paths;
  const directory = join(folder, "hooks");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((file) => file.endsWith(".hook.ts"))
    .sort()
    .map((file) => {
      const word = camel(file.slice(0, -".hook.ts".length));
      const module = importPath(output, root, join(directory, file));
      return `        readonly ${JSON.stringify(`${service}.${word}`)}: typeof import(${JSON.stringify(module)}).${word};`;
    });
}

/** A kebab-case file stem as the camelCase word its export is named. */
function camel(stem: string): string {
  return stem.replace(/-([a-z0-9])/gu, (_, letter: string) => letter.toUpperCase());
}
