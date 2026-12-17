/**
 * What the import commands read of the application's own files (design D23, Labs), by syntax and
 * without loading a module: each service folder's import, if its `service.ts` has one; the
 * `<service>.<word>` names the files under `src/routes` already mount or serve, and the methods and
 * paths they serve; the middleware the application's own services list; and the files that still
 * name a service. Each read is one glob and one text read per file, done only when one of the
 * on-demand commands runs.
 */
import { join } from "node:path";
import { Effect, Option } from "effect";
import { camelCaseSegment } from "relkit/contracts";
import { parseRouteFilePathEffect } from "../compiler/route-file.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import { servedRouteKey } from "./import-mount-files.js";
import { isOwnMountFile } from "./import-mount-shapes.js";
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

/** An HTTP method key in a route file. */
const METHOD = /\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|ALL)\s*:/gu;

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
 * The methods and paths the route files under `src/routes` already serve.
 * @param root - The application root.
 * @returns The `servedRouteKey` of each method key of each `route.ts` whose path RelKit accepts.
 * @experimental
 */
export const servedRoutesEffect = Effect.fn("Imports.servedRoutes")(function* (root: string) {
  const files = yield* CliFileSystem;
  const served = new Set<string>();
  for (const file of yield* files.files(root, ["src/routes/**/route.ts"])) {
    const parsed = yield* parseRouteFilePathEffect(file).pipe(Effect.option);
    if (Option.isNone(parsed)) continue;
    for (const match of (yield* files.readText(join(root, file))).matchAll(METHOD))
      served.add(servedRouteKey(match[1]!, parsed.value));
  }

  return served;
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
 * The mount files an import command wrote for one service, and every other file that names it.
 * @param root - The application root.
 * @param folder - The service's folder, whose files are left out.
 * @returns `mountsOnly`: files under `src/routes` in the exact shape the commands write for the
 *   service (`isOwnMountFile`); `referring`: every other file under `src` that names the service,
 *   as a quoted `<service>.<word>`, a `.<service>.` client path, or a sibling import's
 *   `services: { ...: "<folder>" }`.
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
    const own = [...text.matchAll(NAME)].some((match) => match[1]!.startsWith(`${service}.`));
    // A sibling import binds the folder by name in `services: { <sibling>: "<folder>" }`.
    const sibling = new RegExp(`\\bservices\\s*:\\s*\\{[^}]*["'\`]${folder}["'\`]`, "u");
    if (file.startsWith("src/routes/") && isOwnMountFile(text, service)) mountsOnly.push(file);
    else if (own || text.includes(`.${service}.`) || sibling.test(text)) referring.push(file);
  }

  return { mountsOnly, referring };
});
