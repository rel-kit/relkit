/** Finds the setting a configuration issue is about in `relkit.config.ts`. */
import ts from "../typescript-parser.js";

/** A position in the file, one-based. */
export interface ConfigLocation {
  readonly line: number;
  readonly column: number;
}

/**
 * Locates a setting by its path. A setting that comes from a variable or a spread is not in the
 * object, so the innermost part that is there is used.
 * @param source - Text of the configuration file.
 * @param path - Path of the setting, such as `server.apiDocs.ui`.
 * @returns Its position; the start of the file when it defines no application.
 */
export function configLocation(source: string, path: string): ConfigLocation {
  const file = ts.createSourceFile("relkit.config.ts", source, ts.ScriptTarget.Latest, true);
  const config = definition(file);
  const names = path.split(/[.[\]]+/u).filter((name) => name !== "");
  const node = config === undefined ? undefined : settingIn(config, names);
  if (node === undefined) {
    return { line: 1, column: 1 };
  }

  const { line, character } = file.getLineAndCharacterOfPosition(node.getStart(file));

  return { line: line + 1, column: character + 1 };
}

/** The call of `defineApp`, or the object of a file that exports one without it. */
function definition(node: ts.Node): ts.Expression | undefined {
  const defines =
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "defineApp";
  if (defines) {
    return node;
  } else if (ts.isExportAssignment(node) && ts.isObjectLiteralExpression(node.expression)) {
    return node.expression;
  } else {
    return ts.forEachChild(node, definition);
  }
}

function settingIn(config: ts.Expression, names: readonly string[]): ts.Node {
  const object = ts.isCallExpression(config) ? config.arguments[0] : config;

  return names.reduce<{ readonly found: ts.Node; readonly value: ts.Node | undefined }>(
    ({ found, value }, name) => {
      const property =
        value !== undefined && ts.isObjectLiteralExpression(value)
          ? value.properties.find((entry) => nameOf(entry) === name)
          : undefined;

      return property === undefined
        ? { found, value: undefined }
        : {
            found: property,
            value: ts.isPropertyAssignment(property) ? property.initializer : undefined,
          };
    },
    { found: config, value: object },
  ).found;
}

function nameOf({ name }: ts.ObjectLiteralElementLike): string | undefined {
  return name !== undefined && (ts.isIdentifier(name) || ts.isStringLiteral(name))
    ? name.text
    : undefined;
}
