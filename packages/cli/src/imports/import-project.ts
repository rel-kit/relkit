/**
 * What the import commands read of the application's own files (design D23, Labs), by syntax and
 * without loading a module: each service folder's import, if its `service.ts` has one; the
 * `<service>.<word>` names the files under `src/routes` already mount or serve; the middleware the
 * application's own services list; and the files that still name a service. Each read is one glob
 * and one text read per file, done only when one of the on-demand commands runs.
 */
import { join } from "node:path";
import { Effect } from "effect";
import { camelCaseSegment } from "relkit/contracts";
import { CliFileSystem } from "../services/filesystem.service.js";
import { readImportSource, type ImportSourceFacts } from "./import-source.js";

/**
 * One service folder that imports an export.
 * @experimental
 */
export interface ProjectImport {
  /** The folder, such as `payments-eu`. */
  readonly folder: string;
  /** The import as its `service.ts` declares it. */
  readonly facts: ImportSourceFacts;
}

/** A quoted `<service>.<word>` name in source text. */
const NAME = /["'`]([a-z][A-Za-z0-9]*\.[a-z][A-Za-z0-9]*)["'`]/gu;

/**
 * The application's imports, one per service folder that has one.
 * @param root - The application root.
 * @returns The imports, by folder order.
 * @experimental
 */
export const projectImportsEffect = Effect.fn("Imports.projectImports")(function* (root: string) {
  const files = yield* CliFileSystem;
  const imports: ProjectImport[] = [];
  for (const file of yield* files.files(root, ["src/services/*/service.ts"])) {
    const facts = readImportSource(yield* files.readText(join(root, file)));
    if (facts !== undefined) imports.push({ folder: file.split("/")[2]!, facts });
  }

  return imports;
});

/**
 * The names the files under `src/routes` already mount or serve.
 * @param root - The application root.
 * @returns Each quoted `<service>.<word>` name in a route or middleware file.
 * @experimental
 */
export const mountedNamesEffect = Effect.fn("Imports.mountedNames")(function* (root: string) {
  const files = yield* CliFileSystem;
  const names = new Set<string>();
  for (const file of yield* files.files(root, ["src/routes/**/*.ts"]))
    for (const match of (yield* files.readText(join(root, file))).matchAll(NAME))
      names.add(match[1]!);

  return names;
});

/**
 * The middleware the application's own services list in `defineService({ middleware: [...] })`.
 * @param root - The application root.
 * @returns Each listed `<service>.<word>` name.
 * @experimental
 */
export const ownedMiddlewareEffect = Effect.fn("Imports.ownedMiddleware")(function* (root: string) {
  const files = yield* CliFileSystem;
  const names = new Set<string>();
  for (const file of yield* files.files(root, ["src/services/*/service.ts", "src/*/service.ts"])) {
    const text = yield* files.readText(join(root, file));
    for (const list of text.matchAll(/\bmiddleware\s*:\s*\[([^\]]*)\]/gu))
      for (const match of list[1]!.matchAll(NAME)) names.add(match[1]!);
  }

  return names;
});

/**
 * The route and middleware files that name only one service, and every other file that names it.
 * @param root - The application root.
 * @param folder - The service's folder, whose files are left out.
 * @returns `mountsOnly`: files under `src/routes` whose every quoted name is the service's;
 *   `referring`: every other file under `src` that names the service, as a quoted
 *   `<service>.<word>` or a `.<service>.` client path.
 * @experimental
 */
export const serviceReferencesEffect = Effect.fn("Imports.serviceReferences")(function* (
  root: string,
  folder: string,
) {
  const files = yield* CliFileSystem;
  const service = camelCaseSegment(folder);
  const mountsOnly: string[] = [];
  const referring: string[] = [];
  for (const file of yield* files.files(root, ["src/**/*.ts", "src/**/*.tsx"])) {
    if (file.startsWith(`src/services/${folder}/`)) continue;
    const text = yield* files.readText(join(root, file));
    const names = [...text.matchAll(NAME)].map((match) => match[1]!);
    const own = names.filter((name) => name.startsWith(`${service}.`));
    if (file.startsWith("src/routes/") && own.length > 0 && own.length === names.length)
      mountsOnly.push(file);
    else if (own.length > 0 || text.includes(`.${service}.`)) referring.push(file);
  }

  return { mountsOnly, referring };
});
