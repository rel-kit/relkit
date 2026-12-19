/**
 * Checks the imports of a built library (design D20, Labs): `tsc` emits specifiers unchanged, so an
 * import that only the package's own `tsconfig.json` or bundler resolves, such as a `paths` alias
 * (`@app/lib/money`) or a relative import without its extension, would fail in an importer's Node.
 * Every relative specifier must name its file with an extension, and every other one must name a
 * `node:` module or a package the package's own `dependencies` or `peerDependencies` list, so an
 * importer installs it. The declarations are checked as well as the JavaScript.
 */
import { builtinModules } from "node:module";
import { join } from "node:path";
import { Effect } from "effect";
import { cliAdapterError } from "../cli-errors.js";
import { CliFileSystem } from "../services/filesystem.service.js";
import ts from "../typescript-parser.js";

/**
 * Fails when a built file imports what an importer cannot load.
 * @param options - The folder of `src`'s output and the packages the manifest lists.
 * @returns Nothing; fails naming each file and specifier.
 */
export const checkLibraryImportsEffect = Effect.fn("Library.imports")(function* (options: {
  readonly built: string;
  readonly installed: ReadonlySet<string>;
}) {
  const files = yield* CliFileSystem;
  const problems = new Set<string>();
  for (const file of yield* files.files(options.built, ["**/*.js", "**/*.d.ts"])) {
    const text = yield* files.readText(join(options.built, file));
    for (const specifier of specifiers(text))
      if (!loadable(options.installed, specifier))
        problems.add(`src/${file.replace(/(?:\.d)?\.ts$|\.js$/u, ".ts")} imports "${specifier}"`);
  }
  if (problems.size > 0)
    return yield* Effect.fail(
      cliAdapterError(
        "library.imports",
        new Error(
          `An importer could not load these imports. Use a relative path with its .js extension, or a package listed in dependencies or peerDependencies: ${[...problems].join("; ")}.`,
        ),
      ),
    );
});

/** Whether an importer's runtime can load a specifier. */
function loadable(installed: ReadonlySet<string>, specifier: string): boolean {
  if (specifier.startsWith(".")) return /\.(?:js|mjs|cjs|json)$/u.test(specifier);
  if (specifier.startsWith("node:") || builtinModules.includes(specifier)) return true;
  const parts = specifier.split("/");
  const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : (parts[0] ?? "");

  return installed.has(name);
}

/** The import and export specifiers of a built file, `import("…")` types included. */
function specifiers(text: string): readonly string[] {
  const source = ts.createSourceFile("built.ts", text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      found.push(node.moduleSpecifier.text);
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] !== undefined &&
      ts.isStringLiteral(node.arguments[0])
    )
      found.push(node.arguments[0].text);
    if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    )
      found.push(node.argument.literal.text);
    ts.forEachChild(node, visit);
  };
  visit(source);

  return found;
}
