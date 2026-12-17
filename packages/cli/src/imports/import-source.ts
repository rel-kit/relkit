/**
 * The text of an import's `service.ts` (design D23, Labs): one `importService` call, exported under
 * the folder's camelCase name, with the options the command chose, and a typed stub for each
 * required hook whose handler throws until the developer writes it. `readImportSource` reads such a
 * file back without loading it: the package, the export and the option keys already written, which
 * `--update`, `remove service` and the sibling offer use.
 */
import { camelCaseSegment } from "relkit/contracts";
import ts from "../typescript-parser.js";

/**
 * What a new import's `service.ts` holds.
 * @experimental
 */
export interface ImportSourceInput {
  /** The service folder, such as `payments-eu`. */
  readonly folder: string;
  /** The package, such as `@acme/moyasar`. */
  readonly packageName: string;
  /** The export's name in the package, such as `moyasar`. */
  readonly exportName: string;
  /** The entry each requirement uses, by option key. */
  readonly entries: Readonly<Record<string, string>>;
  /** Props by key, as source literals. */
  readonly props: Readonly<Record<string, string>>;
  /** The required hooks to stub, with what each is for. */
  readonly hooks: readonly HookStub[];
  /** The folder serving each sibling export, by the sibling's name. */
  readonly services: Readonly<Record<string, string>>;
}

/**
 * A required hook of the contract.
 * @experimental
 */
export interface HookStub {
  /** The hook's word, such as `getCustomer`. */
  readonly word: string;
  /** What the hook is for, from the contract. */
  readonly description: string;
}

/**
 * Renders a new import's `service.ts`.
 * @param input - The import and its options.
 * @returns The module's text.
 * @experimental
 */
export function importSource(input: ImportSourceInput): string {
  const service = camelCaseSegment(input.folder);
  // An export named like the folder would shadow the constant, so it is imported under an alias.
  const local = input.exportName === service ? `${input.exportName}Export` : input.exportName;
  const specifier = local === input.exportName ? local : `${input.exportName} as ${local}`;
  const options = [
    ...Object.entries(input.entries).map(([key, entry]) => `  ${key}: ${JSON.stringify(entry)},`),
    ...block("props", Object.entries(input.props), ([key, value]) => [`    ${key}: ${value},`]),
    ...block("hooks", input.hooks, (hook) => hookStubLines(hook, input.folder, "    ")),
    ...block("services", Object.entries(input.services), ([sibling, folder]) => [
      `    ${sibling}: ${JSON.stringify(folder)},`,
    ]),
  ];
  const call =
    options.length === 0
      ? `importService(${local})`
      : `importService(${local}, {\n${options.join("\n")}\n})`;
  return `/** Imports ${input.exportName} from ${input.packageName} as ${service}. */
import { ${specifier} } from ${JSON.stringify(input.packageName)};
import { importService } from "relkit/services";

export const ${service} = ${call};
`;
}

/**
 * The lines of a typed hook stub.
 * @param hook - The hook.
 * @param folder - The import's folder, named in the error.
 * @param indent - The indent of the hook's key.
 * @returns The stub's lines; its input and output types come from the export's contract.
 * @experimental
 */
export function hookStubLines(hook: HookStub, folder: string, indent: string): readonly string[] {
  const file = `src/services/${folder}/service.ts`;
  return [
    `${indent}// Required.${hook.description ? ` ${hook.description}` : ""} Typed from the export's contract.`,
    `${indent}${hook.word}: {`,
    `${indent}  handler: async (_input) => {`,
    `${indent}    throw new Error(${JSON.stringify(`Write the ${hook.word} hook in ${file}.`)});`,
    `${indent}  },`,
    `${indent}},`,
  ];
}

/**
 * Renders one nested option object, or nothing when it has no member.
 * @typeParam Item - One member's data.
 * @param key - The option key.
 * @param items - The members.
 * @param lines - Renders one member's lines.
 * @returns The option's lines.
 */
function block<Item>(
  key: string,
  items: readonly Item[],
  lines: (item: Item) => readonly string[],
): readonly string[] {
  return items.length === 0 ? [] : [`  ${key}: {`, ...items.flatMap(lines), "  },"];
}

/**
 * An import as its `service.ts` declares it.
 * @experimental
 */
export interface ImportSourceFacts {
  /** The package the export is imported from. */
  readonly packageName: string;
  /** The export's name in the package. */
  readonly exportName: string;
  /** The option keys written at the top level, such as `cache`. */
  readonly keys: ReadonlySet<string>;
  /** The top-level options written as a string literal, such as `cache: "fast"`. */
  readonly values: Readonly<Record<string, string>>;
  /** The keys of `props`. */
  readonly props: ReadonlySet<string>;
  /** The words of `hooks`. */
  readonly hooks: ReadonlySet<string>;
  /** The renamed variables: the package's name to the name the application reads. */
  readonly env: Readonly<Record<string, string>>;
}

/**
 * Reads an import from a `service.ts` without loading it.
 * @param text - The module's text.
 * @returns The import's facts, or undefined when the module calls no `importService` on an
 *   imported binding.
 * @experimental
 */
export function readImportSource(text: string): ImportSourceFacts | undefined {
  if (!text.includes("importService")) return undefined;
  const file = ts.createSourceFile("service.ts", text, ts.ScriptTarget.Latest, true);
  let call: ts.CallExpression | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(file) === "importService")
      call ??= node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  const first = call?.arguments[0];
  if (call === undefined || first === undefined || !ts.isIdentifier(first)) return undefined;
  for (const statement of file.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings === undefined || !ts.isNamedImports(bindings)) continue;
    const element = bindings.elements.find((item) => item.name.text === first.text);
    if (element === undefined) continue;
    const options = call.arguments[1];
    const object =
      options !== undefined && ts.isObjectLiteralExpression(options) ? options : undefined;
    return {
      packageName: statement.moduleSpecifier.text,
      exportName: (element.propertyName ?? element.name).text,
      keys: new Set(namesOf(object)),
      values: Object.fromEntries(
        (object?.properties ?? []).flatMap((property) =>
          ts.isPropertyAssignment(property) &&
          ts.isStringLiteral(property.initializer) &&
          nameOf(property.name) !== undefined
            ? [[nameOf(property.name)!, property.initializer.text]]
            : [],
        ),
      ),
      props: new Set(namesOf(nested(object, "props"))),
      hooks: new Set(namesOf(nested(object, "hooks"))),
      env: Object.fromEntries(
        (nested(object, "env")?.properties ?? []).flatMap((property) => {
          const renamed = ts.isPropertyAssignment(property)
            ? property.initializer.getText(file).match(/\(\s*["'`]([^"'`]+)["'`]/u)?.[1]
            : undefined;
          const name = property.name === undefined ? undefined : nameOf(property.name);
          return name === undefined || renamed === undefined ? [] : [[name, renamed]];
        }),
      ),
    };
  }
  return undefined;
}

/** The static member names of an object literal. */
function namesOf(object: ts.ObjectLiteralExpression | undefined): readonly string[] {
  return (object?.properties ?? []).flatMap((property) => {
    const name = property.name === undefined ? undefined : nameOf(property.name);
    return name === undefined ? [] : [name];
  });
}

/** A nested object literal under a static key. */
function nested(
  object: ts.ObjectLiteralExpression | undefined,
  key: string,
): ts.ObjectLiteralExpression | undefined {
  const found = object?.properties.find(
    (property) => property.name !== undefined && nameOf(property.name) === key,
  );
  return found !== undefined &&
    ts.isPropertyAssignment(found) &&
    ts.isObjectLiteralExpression(found.initializer)
    ? found.initializer
    : undefined;
}

/** A property's static name. */
function nameOf(name: ts.PropertyName): string | undefined {
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : undefined;
}
