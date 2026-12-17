/**
 * The rules an exported service must meet (spec `exported-services`, design D7, D14 and D18, Labs),
 * read from syntax when the type-check is planned: a hook listed under `dependencies.hooks` that
 * `exportService` does not declare, a declared hook nobody lists (a warning), a dependency on a
 * service of the package that is not exported, an import from outside the service's folder and
 * `src/lib/`, raw SQL, and a hook without a default that has no `dev` implementation (a warning).
 * Each rule is one function over one exported service; `exportServiceFindings` runs them all.
 */
import type { Diagnostic } from "relkit/diagnostics";
import { dirname, resolve } from "node:path";
import ts from "../../typescript-parser.js";
import { unwrap } from "../event-source-diagnostics-support.js";
import { exportFileFindings } from "./export-file-checks.js";
import { declaredHooks, listedEntries } from "./export-service-syntax.js";
import {
  EXPORT_CODES,
  exportFinding,
  projectPath,
  type ExportedServiceScope,
  type ExportScope,
} from "./export-scope.js";

type Rule = (service: ExportedServiceScope, scope: ExportScope) => readonly Diagnostic[];

/**
 * Runs every rule of the `exported-services` spec that syntax can decide.
 * @param scope - The project's exported services.
 * @returns The diagnostics of every exported service; none in a project without `export.ts`.
 */
export function exportServiceFindings(scope: ExportScope): readonly Diagnostic[] {
  const rules: readonly Rule[] = [crossServiceFindings, outsideImportFindings, rawSqlFindings];
  return [...scope.services.values()].flatMap((service) => {
    const file = exportFileFindings(service, scope.projectRoot);
    // The hooks are read from export.ts, so a malformed one would only repeat its own error.
    const hooks = file.length === 0 ? hookFindings(service, scope) : [];
    return [...file, ...hooks, ...rules.flatMap((rule) => rule(service, scope))];
  });
}

/** Hooks listed and not declared, declared and not listed, and required without a `dev` value. */
function hookFindings(service: ExportedServiceScope, scope: ExportScope): readonly Diagnostic[] {
  const declared = declaredHooks(service, scope);
  const found: Diagnostic[] = [];
  const listed = new Set<string>();
  for (const entry of listedEntries(service, "hooks")) {
    const [owner, word] = entry.name.split(".");
    if (owner !== service.name || word === undefined) continue;
    listed.add(word);
    if (!declared.hooks.has(word))
      found.push(
        exportFinding(
          entry.source,
          entry.node,
          {
            code: EXPORT_CODES.hookUndeclared,
            severity: "error",
            message: `${entry.owner} lists the hook ${entry.name}, which exportService does not declare.`,
            suggestion: `Declare it in hooks/${word}.hook.ts with exportService.hook({ … }) and add it to the hooks of exportService.`,
          },
          scope.projectRoot,
        ),
      );
  }
  for (const [word, hook] of declared.hooks) {
    if (!listed.has(word))
      found.push(
        exportFinding(
          declared.source,
          hook.node,
          {
            code: EXPORT_CODES.hookUnused,
            severity: "warning",
            message: `exportService declares the hook ${service.name}.${word}, and no descriptor lists it.`,
            suggestion: `List it under dependencies: { hooks: ["${service.name}.${word}"] } where it is called, or remove it.`,
          },
          scope.projectRoot,
        ),
      );
    if (!hook.defaulted && !declared.dev.has(word))
      found.push(
        exportFinding(
          declared.source,
          hook.node,
          {
            code: EXPORT_CODES.devValue,
            severity: "warning",
            message: `The hook ${service.name}.${word} has no default and no dev implementation, so the package's own server cannot call it.`,
            suggestion: `Add dev: { hooks: { ${word}: async (input) => … } } to exportService.`,
          },
          scope.projectRoot,
        ),
      );
  }
  return found;
}

/** Dependencies on a service of the package that has no `export.ts`. */
function crossServiceFindings(
  service: ExportedServiceScope,
  scope: ExportScope,
): readonly Diagnostic[] {
  return listedEntries(service)
    .filter(({ kind, name }) => {
      const owner = name.split(".")[0]!;
      return (
        kind !== "databases" &&
        owner !== service.name &&
        scope.serviceNames.has(owner) &&
        !scope.services.has(owner)
      );
    })
    .map((entry) =>
      exportFinding(
        entry.source,
        entry.node,
        {
          code: EXPORT_CODES.crossService,
          severity: "error",
          message: `${entry.owner} depends on ${entry.name}, and ${entry.name.split(".")[0]} is not an exported service of this package.`,
          suggestion:
            "Move what it needs into this service, or export that service too with its own export.ts.",
        },
        scope.projectRoot,
      ),
    );
}

/** Imports of files outside the service's folder and `src/lib/`. */
function outsideImportFindings(
  service: ExportedServiceScope,
  scope: ExportScope,
): readonly Diagnostic[] {
  const lib = `${scope.projectRoot.replaceAll("\\", "/")}/src/lib/`;
  const found: Diagnostic[] = [];
  for (const { source, imports } of service.files)
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
      const specifier = statement.moduleSpecifier;
      if (specifier === undefined || !ts.isStringLiteral(specifier)) continue;
      const relative = specifier.text.startsWith(".");
      const resolved = imports.get(specifier.text);
      if (!relative && resolved === undefined) continue;
      const target = (resolved ?? resolve(dirname(source.fileName), specifier.text)).replaceAll(
        "\\",
        "/",
      );
      // A package import is outside the project; an alias (`#lib`, tsconfig `paths`) that resolves
      // into `src` is not.
      if (!relative && !target.startsWith(`${scope.projectRoot.replaceAll("\\", "/")}/src/`))
        continue;
      if (target.startsWith(`${service.directory}/`) || target.startsWith(lib)) continue;
      found.push(
        exportFinding(
          source,
          statement,
          {
            code: EXPORT_CODES.outsideImport,
            severity: "error",
            message: `${projectPath(scope, source.fileName)} imports ${projectPath(scope, target)}, outside the exported service ${service.name}.`,
            suggestion:
              "Import only files of the service's folder and plain helpers under src/lib/; reach other services by name.",
          },
          scope.projectRoot,
        ),
      );
    }
  return found;
}

/** Raw SQL: the `sql` tag of `relkit/database`, and `query` on a database. */
function rawSqlFindings(service: ExportedServiceScope, scope: ExportScope): readonly Diagnostic[] {
  const found: Diagnostic[] = [];
  for (const { source } of service.files) {
    const visit = (node: ts.Node): void => {
      if (isRawSql(node))
        found.push(
          exportFinding(
            source,
            node,
            {
              code: EXPORT_CODES.rawSql,
              severity: "error",
              message:
                "An exported service runs raw SQL, whose table names would not follow the importing folder.",
              suggestion:
                "Use the entity repositories of context.database instead of sql and database.query.",
            },
            scope.projectRoot,
          ),
        );
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/**
 * Whether a node is a value import of `sql` from `relkit/database`, `sql` read from a namespace
 * import of it, or a `database.query(…)` call.
 */
function isRawSql(node: ts.Node): boolean {
  if (
    ts.isImportSpecifier(node) &&
    !node.isTypeOnly &&
    (node.propertyName ?? node.name).text === "sql"
  ) {
    const declaration = node.parent.parent.parent;
    return (
      !declaration.importClause?.isTypeOnly &&
      ts.isStringLiteral(declaration.moduleSpecifier) &&
      declaration.moduleSpecifier.text === "relkit/database"
    );
  }
  if (
    ts.isPropertyAccessExpression(node) &&
    node.name.text === "sql" &&
    ts.isIdentifier(node.expression)
  ) {
    const binding = node
      .getSourceFile()
      .statements.find(
        (statement): statement is ts.ImportDeclaration =>
          ts.isImportDeclaration(statement) &&
          statement.importClause?.namedBindings !== undefined &&
          ts.isNamespaceImport(statement.importClause.namedBindings) &&
          statement.importClause.namedBindings.name.text ===
            (node.expression as ts.Identifier).text,
      );
    return (
      binding !== undefined &&
      !binding.importClause?.isTypeOnly &&
      ts.isStringLiteral(binding.moduleSpecifier) &&
      binding.moduleSpecifier.text === "relkit/database"
    );
  }
  if (!ts.isCallExpression(node)) return false;
  const callee = unwrap(node.expression);
  return (
    ts.isPropertyAccessExpression(callee) &&
    callee.name.text === "query" &&
    /(^|\.)databases?(\.|$)/u.test(callee.expression.getText())
  );
}
