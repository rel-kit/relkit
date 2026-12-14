/**
 * `RELKIT_DEPRECATED_ENV_BUILDER` (design D14, D17), read from syntax: an import of `env` from
 * `relkit/config` or `relkit`, where the builder is named `envVar` now. Reported once per import by
 * `relkit check`, at the level of `check.deprecated`; the running application prints nothing and
 * `env`, the same builder, keeps working.
 */
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource } from "./authored-sources.js";
import { syntaxWarning } from "./syntax-deprecation.js";

const GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#env-var";
const MODULES = new Set(["relkit", "relkit/config"]);
const DEPRECATION = {
  code: NORMALIZE_CODES.envBuilder,
  message: 'env is named envVar now. Import envVar instead: envVar.string("DATABASE_URL").',
  suggestion: `Run relkit migrate: rule env-var rewrites the import and its uses. See ${GUIDE}.`,
};

/**
 * Finds the imports of `env` in one file.
 * @param authored - File and its resolved imports.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns One warning per import specifier.
 */
export function envBuilderFindings(
  authored: AuthoredSource,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = authored;
  const found: Diagnostic[] = [];
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    if (!MODULES.has(statement.moduleSpecifier.text)) continue;
    const clause = statement.importClause;
    // A type-only import names no value, so it cannot call the builder.
    if (clause === undefined || clause.isTypeOnly) continue;
    const bindings = clause.namedBindings;
    if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
    for (const specifier of bindings.elements) {
      const imported = (specifier.propertyName ?? specifier.name).text;
      if (imported === "env" && !specifier.isTypeOnly)
        found.push(syntaxWarning(source, specifier, DEPRECATION, projectRoot));
    }
  }
  return found;
}
