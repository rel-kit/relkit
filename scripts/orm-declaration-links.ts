/** Reads what one declaration file imports, re-exports and declares, for `orm-declarations.ts`. */
import ts from "relkit-typescript";

/** One imported or re-exported name: what the other module calls it, and what this file exports. */
export interface LinkedName {
  readonly source: string;
  readonly exported: string;
}

/** A module specifier of a declaration file with the names taken from it. */
export interface DeclarationLink {
  readonly specifier: string;
  readonly names: readonly LinkedName[];
}

/** The module links of one declaration file. */
export interface DeclarationLinks {
  /** `import` statements and inline `import("…")` types: used by the file's own declarations. */
  readonly imports: readonly DeclarationLink[];
  /** `export { a } from "…"` and `export * as a from "…"`. */
  readonly reexports: readonly DeclarationLink[];
  /** `export * from "…"`. */
  readonly stars: readonly DeclarationLink[];
  /** Names the file declares or exports from its own scope. */
  readonly declared: ReadonlySet<string>;
}

const ALL = "*";
const whole: readonly LinkedName[] = [{ source: ALL, exported: ALL }];

function specifierOf(node: ts.Expression | undefined): string | undefined {
  return node && ts.isStringLiteral(node) ? node.text : undefined;
}

function importedNames(clause: ts.ImportClause | undefined): readonly LinkedName[] {
  const bindings = clause?.namedBindings;
  if (!clause || clause.name || !bindings || ts.isNamespaceImport(bindings)) return whole;
  return bindings.elements.map((element) => ({
    source: (element.propertyName ?? element.name).text,
    exported: element.name.text,
  }));
}

/**
 * Parses a declaration file into its module links.
 * @param file - File name, for the parser. @param text - The file's text.
 * @returns Its imports, re-exports and declared names.
 */
export function declarationLinks(file: string, text: string): DeclarationLinks {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const imports: DeclarationLink[] = [];
  const reexports: DeclarationLink[] = [];
  const stars: DeclarationLink[] = [];
  const declared = new Set<string>();
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      const specifier = specifierOf(statement.moduleSpecifier);
      if (specifier) imports.push({ specifier, names: importedNames(statement.importClause) });
    } else if (ts.isExportDeclaration(statement)) {
      const specifier = specifierOf(statement.moduleSpecifier);
      const clause = statement.exportClause;
      if (!specifier) {
        if (clause && ts.isNamedExports(clause))
          for (const element of clause.elements) declared.add(element.name.text);
      } else if (!clause) stars.push({ specifier, names: whole });
      else if (ts.isNamespaceExport(clause))
        reexports.push({ specifier, names: [{ source: ALL, exported: clause.name.text }] });
      else
        reexports.push({
          specifier,
          names: clause.elements.map((element) => ({
            source: (element.propertyName ?? element.name).text,
            exported: element.name.text,
          })),
        });
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations)
        if (ts.isIdentifier(declaration.name)) declared.add(declaration.name.text);
    } else {
      const name = (statement as { name?: ts.Node }).name;
      if (name && ts.isIdentifier(name)) declared.add(name.text);
    }
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      const specifier = specifierOf(node.argument.literal as ts.Expression);
      const qualifier = node.qualifier;
      const name = !qualifier ? ALL : ts.isIdentifier(qualifier) ? qualifier.text : ALL;
      if (specifier) imports.push({ specifier, names: [{ source: name, exported: name }] });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { imports, reexports, stars, declared };
}
