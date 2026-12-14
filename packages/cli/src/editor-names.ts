/**
 * Names in the editor (design D4, D19). A string whose contextual type holds its own text, and whose
 * text is a key of a `Relkit.Names` interface, names the descriptor that interface's entry points
 * at, so go-to-definition opens the defining file. Where one name is both a task's and a job's,
 * the place the string is written decides, as the rename's reference finder reads it. Nothing here
 * reports an error: an unknown name is the compiler's own error from the generated registry.
 */
import type ts from "./typescript-parser.js";
import { NAMES_INTERFACES } from "./compiler/context-registry-names.js";
import { stringAt } from "./editor-project.js";
import { kindsNamedBy } from "./rename/rename-names.js";
import { KIND_SUFFIX } from "./rename/rename-target.js";
import type { RenameKind } from "./rename/rename.types.js";
import type { NamedDescriptor } from "./editor.types.js";

/** The global namespace that holds the generated name registries, and its namespace. */
const REGISTRY_PATH = "Relkit.Names".split(".");

/**
 * The rename kinds of each `Relkit.Names` interface, from the registry's own list: a function
 * name may be an event function's, and an interface of no renamed kind (services, middleware)
 * maps to none.
 */
export const REGISTRY_KINDS: Readonly<Record<string, readonly RenameKind[]>> = Object.fromEntries(
  NAMES_INTERFACES.map(([title, kind]): readonly [string, readonly RenameKind[]] => {
    if (kind === "function") return [title, ["function", "event-function"]];
    return [title, isRenameKind(kind) ? [kind] : []];
  }),
);

/**
 * Whether a descriptor kind is one `relkit rename` renames.
 * @param kind - A descriptor kind from the registry's list.
 * @returns True for a rename kind.
 */
function isRenameKind(kind: string): kind is RenameKind {
  return Object.hasOwn(KIND_SUFFIX, kind);
}

/**
 * Finds the descriptor the string at a position names and returns its declaration.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param fileName - The file the editor asks about.
 * @param position - The caret.
 * @returns The definition, or undefined when the position names nothing in `Relkit.Names`.
 */
export function nameDefinition(
  typescript: typeof ts,
  program: ts.Program,
  fileName: string,
  position: number,
): ts.DefinitionInfoAndBoundSpan | undefined {
  const source = program.getSourceFile(fileName);
  const literal = source === undefined ? undefined : stringAt(typescript, source, position);
  if (source === undefined || literal === undefined) return undefined;
  const found = namedDescriptors(typescript, program, literal);
  if (found.length === 0) return undefined;
  return {
    textSpan: { start: literal.getStart(source) + 1, length: literal.text.length },
    definitions: found.map(({ name, declaration }) => {
      const target = declaration.getSourceFile();
      const named = (declaration as { readonly name?: ts.Node }).name;
      const at = named !== undefined && typescript.isIdentifier(named) ? named : declaration;
      return {
        fileName: target.fileName,
        textSpan: { start: at.getStart(target), length: at === named ? at.getWidth(target) : 0 },
        kind: typescript.ScriptElementKind.constElement,
        name,
        containerKind: typescript.ScriptElementKind.unknown,
        containerName: "",
      };
    }),
  };
}

/**
 * The `Relkit.Names` entries a string spells where its contextual type holds its text.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param literal - The string.
 * @returns One entry per interface that holds the name, narrowed by where the string is written.
 */
export function namedDescriptors(
  typescript: typeof ts,
  program: ts.Program,
  literal: ts.StringLiteral,
): readonly NamedDescriptor[] {
  const checker = program.getTypeChecker();
  // An `id` declares the descriptor's own stored ID; it is no reference.
  const parent = literal.parent;
  if (typescript.isPropertyAssignment(parent) && parent.name.getText() === "id") return [];
  const contextual = checker.getContextualType(literal);
  if (contextual === undefined || !holdsLiteral(contextual, literal.text)) return [];
  const found = [...namesRegistries(typescript, checker, literal.getSourceFile())].flatMap(
    ([registry, symbol]) => {
      const entry = checker.getDeclaredTypeOfSymbol(symbol).getProperty(literal.text);
      const declaration = entry && descriptorDeclaration(typescript, checker, entry);
      return declaration === undefined ? [] : [{ name: literal.text, registry, declaration }];
    },
  );
  if (found.length < 2) return found;
  const kindsOf = (entry: NamedDescriptor) => REGISTRY_KINDS[entry.registry] ?? [];
  const written = kindsNamedBy(literal, found.flatMap(kindsOf));
  const narrowed = found.filter((entry) => kindsOf(entry).some((kind) => written.includes(kind)));
  return narrowed.length > 0 ? narrowed : found;
}

/**
 * The interfaces of `Relkit.Names` in reach of a file, by name.
 * @param typescript - The editor's TypeScript.
 * @param checker - The program's checker.
 * @param source - A file of the program.
 * @returns Each interface's symbol; none when no registry is in the program.
 */
export function namesRegistries(
  typescript: typeof ts,
  checker: ts.TypeChecker,
  source: ts.SourceFile,
): ReadonlyMap<string, ts.Symbol> {
  const [outer, inner] = REGISTRY_PATH;
  const relkit = checker
    .getSymbolsInScope(source, typescript.SymbolFlags.Namespace)
    .find((symbol) => symbol.name === outer);
  const names = relkit && checker.getExportsOfModule(relkit).find(({ name }) => name === inner);
  const members = names === undefined ? [] : checker.getExportsOfModule(names);
  return new Map(
    members
      .filter((symbol) => (symbol.flags & typescript.SymbolFlags.Interface) !== 0)
      .map((symbol) => [symbol.name, symbol] as const),
  );
}

/**
 * The declaration a registry entry's type points at: `(typeof import("…"))["export"]`, or
 * `typeof import("…").export`.
 * @param typescript - The editor's TypeScript.
 * @param checker - The program's checker.
 * @param entry - The entry's property symbol.
 * @returns The exported descriptor's declaration, or undefined for another form.
 */
export function descriptorDeclaration(
  typescript: typeof ts,
  checker: ts.TypeChecker,
  entry: ts.Symbol,
): ts.Declaration | undefined {
  let type = entry.declarations?.find(typescript.isPropertySignature)?.type;
  while (type !== undefined && typescript.isParenthesizedTypeNode(type)) type = type.type;
  if (type === undefined) return undefined;
  let symbol: ts.Symbol | undefined;
  if (typescript.isIndexedAccessTypeNode(type)) {
    const index = type.indexType;
    if (typescript.isLiteralTypeNode(index) && typescript.isStringLiteral(index.literal))
      symbol = checker.getTypeFromTypeNode(type.objectType).getProperty(index.literal.text);
  } else if (typescript.isImportTypeNode(type) && type.qualifier !== undefined) {
    const qualifier = type.qualifier;
    symbol = checker.getSymbolAtLocation(
      typescript.isIdentifier(qualifier) ? qualifier : qualifier.right,
    );
  }
  if (symbol !== undefined && (symbol.flags & typescript.SymbolFlags.Alias) !== 0)
    symbol = checker.getAliasedSymbol(symbol);
  return symbol?.declarations?.[0];
}

/**
 * Whether a type is, or unites or intersects, the string literal type of a text.
 * @param type - The contextual type.
 * @param text - The string's text.
 * @returns True when the text is one of the type's literals.
 */
function holdsLiteral(type: ts.Type, text: string): boolean {
  if (type.isStringLiteral()) return type.value === text;
  return type.isUnionOrIntersection() && type.types.some((member) => holdsLiteral(member, text));
}
