/**
 * Which authored files belong to an exported service (design D1, Labs): a service folder
 * `src/services/<name>/` that holds an `export.ts`, and every authored file under it. The rules of
 * the `exported-services` spec run only on these files, and only when the type-check is planned
 * (never before the cache lookup of `fast-start-and-build`); a project without an `export.ts` gets an
 * empty scope and no further work.
 * It also builds the error and warning every rule reports, with the codes they share.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { relative } from "node:path";
import ts from "../../typescript-parser.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";

/** The codes of the exported-service rules (design D2). */
export const EXPORT_CODES = Object.freeze({
  file: "RELKIT_SERVICE_EXPORT_FILE",
  envDynamic: "RELKIT_SERVICE_EXPORT_ENV_DYNAMIC",
  processEnv: "RELKIT_SERVICE_EXPORT_PROCESS_ENV",
  envUndefined: "RELKIT_SERVICE_EXPORT_ENV_UNDEFINED",
  hookUndeclared: "RELKIT_SERVICE_EXPORT_HOOK_UNDECLARED",
  hookUnused: "RELKIT_SERVICE_EXPORT_HOOK_UNUSED",
  crossService: "RELKIT_SERVICE_EXPORT_CROSS_SERVICE",
  outsideImport: "RELKIT_SERVICE_EXPORT_OUTSIDE_IMPORT",
  siblingEntity: "RELKIT_SERVICE_EXPORT_SIBLING_ENTITY",
  rawSql: "RELKIT_SERVICE_EXPORT_RAW_SQL",
  entityRelation: "RELKIT_SERVICE_EXPORT_ENTITY_RELATION",
  devValue: "RELKIT_SERVICE_EXPORT_DEV_VALUE",
  propsOutside: "RELKIT_SERVICE_EXPORT_PROPS_OUTSIDE",
  dependencyPrivate: "RELKIT_DEPENDENCY_PRIVATE",
});

/** One exported service: its folder, its `export.ts` and the authored files under the folder. */
export interface ExportedServiceScope {
  /** The folder's name, which is the service's name. */
  readonly name: string;
  /** Absolute folder, with forward slashes and no trailing slash. */
  readonly directory: string;
  /** The `export.ts` file. */
  readonly exportFile: AuthoredSource;
  /** Every authored file under the folder, `export.ts` included. */
  readonly files: readonly AuthoredSource[];
}

/** What a rule needs about the whole project. */
export interface ExportScope {
  readonly projectRoot: string;
  /** Exported services by name; empty when the project has no `export.ts`. */
  readonly services: ReadonlyMap<string, ExportedServiceScope>;
  /** Names of every service folder, exported or not. */
  readonly serviceNames: ReadonlySet<string>;
  /** The authored files of every service folder, exported or not, by folder name. */
  readonly folders: ReadonlyMap<string, readonly AuthoredSource[]>;
  readonly authored: AuthoredSources;
}

/**
 * Finds the exported services of a project from its authored files.
 * @param authored - The project's authored files.
 * @param projectRoot - Absolute project root.
 * @returns The scope; its `services` is empty in a project without an `export.ts`.
 */
export function exportScope(authored: AuthoredSources, projectRoot: string): ExportScope {
  const root = `${projectRoot.replaceAll("\\", "/")}/src/services/`;
  const folders = new Map<string, AuthoredSource[]>();
  const exports = new Map<string, AuthoredSource>();
  for (const [file, source] of authored.files) {
    if (!file.startsWith(root)) continue;
    const [name, ...rest] = file.slice(root.length).split("/");
    if (name === undefined || rest.length === 0) continue;
    folders.set(name, [...(folders.get(name) ?? []), source]);
    if (rest.length === 1 && rest[0] === "export.ts") exports.set(name, source);
  }
  const services = new Map<string, ExportedServiceScope>();
  for (const [name, exportFile] of exports)
    services.set(name, {
      name,
      directory: `${root}${name}`,
      exportFile,
      files: folders.get(name) ?? [],
    });
  return { projectRoot, services, serviceNames: new Set(folders.keys()), folders, authored };
}

/**
 * Builds the diagnostic of a rule at a node.
 * @param source - File that holds the node.
 * @param node - Place the diagnostic points at.
 * @param finding - Code, severity, message and suggestion.
 * @param projectRoot - Absolute project root for the portable file path.
 * @returns One diagnostic.
 */
export function exportFinding(
  source: ts.SourceFile,
  node: ts.Node,
  finding: {
    readonly code: string;
    readonly severity: "error" | "warning";
    readonly message: string;
    readonly suggestion: string;
  },
  projectRoot: string,
): Diagnostic {
  const point = source.getLineAndCharacterOfPosition(node.getStart(source));
  return createDiagnostic(
    { ...finding, file: source.fileName, line: point.line + 1, column: point.character + 1 },
    { projectRoot },
  );
}

/**
 * A file's path relative to the project, for messages.
 * @param scope - The project scope.
 * @param file - Absolute file.
 * @returns The project-relative path with forward slashes.
 */
export function projectPath(scope: ExportScope, file: string): string {
  return relative(scope.projectRoot, file).replaceAll("\\", "/");
}
