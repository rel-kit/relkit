/**
 * The sibling rule of an exported service (design D18, Labs), read from syntax: a service may call
 * a sibling's public functions, but it may not read a sibling's entities. In an importing
 * application each import sees only its own entities, under its own prefix, so the read would find
 * nothing there. An entity belongs to the exported service whose `entities/` folder declares it,
 * under the key the package's `defineDatabase` registers it with.
 */
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { importOrigins } from "./export-entity-checks.js";
import {
  EXPORT_CODES,
  exportFinding,
  type ExportedServiceScope,
  type ExportScope,
} from "./export-scope.js";

/**
 * Reads of a sibling's entity: `context.database.<key>` or `context.databases.<name>.<key>`, by
 * property, element access or destructuring.
 * @param service - One exported service.
 * @param scope - The project's exported services.
 * @returns One error per read, naming the sibling's public functions.
 */
export function siblingEntityFindings(
  service: ExportedServiceScope,
  scope: ExportScope,
): readonly Diagnostic[] {
  const owners = entityOwners(scope);
  const found: Diagnostic[] = [];
  for (const { source } of service.files) {
    const visit = (node: ts.Node): void => {
      for (const [key, at] of entityReads(node)) {
        const owner = owners.get(key);
        if (owner === undefined || owner === service.name || !scope.services.has(owner)) continue;
        const functions = publicFunctions(scope.services.get(owner)!);
        found.push(
          exportFinding(
            source,
            at,
            {
              code: EXPORT_CODES.siblingEntity,
              severity: "error",
              message: `${service.name} reads ${key}, an entity of its sibling ${owner}. An import sees only its own entities.`,
              suggestion:
                functions.length === 0
                  ? `Add a public function to ${owner} that returns what ${service.name} needs, and call it.`
                  : `Call a public function of ${owner} instead, such as ${functions.join(", ")}, and list it under dependencies.functions.`,
            },
            scope.projectRoot,
          ),
        );
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/**
 * The entity keys a node reads: `<x>.database.<key>`, `<x>.databases.<name>.<key>`, either with an
 * element access (`database["<key>"]`), and the names a destructuring pattern takes from them
 * (`const { <key> } = context.database`, `const { database: { <key> } } = context`).
 * @param node - A node of a source file.
 * @returns Each key with the node to report it at.
 */
function entityReads(node: ts.Node): readonly (readonly [string, ts.Node])[] {
  if (ts.isPropertyAccessExpression(node) && isDatabase(node.expression))
    return [[node.name.text, node]];
  if (
    ts.isElementAccessExpression(node) &&
    isDatabase(node.expression) &&
    ts.isStringLiteralLike(node.argumentExpression)
  )
    return [[node.argumentExpression.text, node]];
  if (!ts.isObjectBindingPattern(node)) return [];
  const parent = node.parent;
  if (
    ts.isVariableDeclaration(parent) &&
    parent.initializer !== undefined &&
    isDatabase(parent.initializer)
  )
    return boundKeys(node);
  if (!ts.isBindingElement(parent)) return [];
  const name = propertyNameOf(parent);
  if (name === "database") return boundKeys(node);
  const grand = parent.parent.parent;
  return ts.isBindingElement(grand) && propertyNameOf(grand) === "databases"
    ? boundKeys(node)
    : [];
}

/**
 * Whether an expression is a database client: `<x>.database`, `database`, or `<x>.databases.<name>`
 * (a property or an element access).
 * @param target - An expression.
 * @returns True for a database client.
 */
function isDatabase(target: ts.Expression): boolean {
  if (ts.isIdentifier(target)) return target.text === "database";
  if (ts.isPropertyAccessExpression(target) && target.name.text === "database") return true;
  const inner =
    ts.isPropertyAccessExpression(target) || ts.isElementAccessExpression(target)
      ? target.expression
      : undefined;
  return (
    inner !== undefined && ts.isPropertyAccessExpression(inner) && inner.name.text === "databases"
  );
}

/**
 * The keys an object binding pattern takes, each reported at its element.
 * @param pattern - The pattern.
 * @returns Each key with its element.
 */
function boundKeys(pattern: ts.ObjectBindingPattern): readonly (readonly [string, ts.Node])[] {
  return pattern.elements.flatMap((element) => {
    const key = propertyNameOf(element);
    return key === undefined ? [] : [[key, element] as const];
  });
}

/**
 * The property a binding element takes: its `propertyName`, else its own identifier.
 * @param element - A binding element.
 * @returns The property's name; undefined for a computed one.
 */
function propertyNameOf(element: ts.BindingElement): string | undefined {
  const property = element.propertyName ?? element.name;
  if (ts.isIdentifier(property) || ts.isStringLiteralLike(property)) return property.text;
  return undefined;
}

const ownersByScope = new WeakMap<ExportScope, ReadonlyMap<string, string>>();

/**
 * Each entity key a `defineDatabase` registers, with the exported service that declares it.
 * @param scope - The package's exported services and files.
 * @returns The owner of each key; a key two services register keeps the last one seen.
 */
function entityOwners(scope: ExportScope): ReadonlyMap<string, string> {
  const cached = ownersByScope.get(scope);
  if (cached !== undefined) return cached;
  const owners = new Map<string, string>();
  for (const { source, imports } of scope.authored.files.values()) {
    if (!source.text.includes("defineDatabase")) continue;
    const origins = importOrigins(source, imports);
    const visit = (node: ts.Node): void => {
      for (const [key, name] of registeredEntities(node)) {
        const origin = origins.get(name);
        const owner = [...scope.services.values()].find(
          (candidate) => origin?.startsWith(`${candidate.directory}/entities/`) === true,
        );
        if (owner !== undefined) owners.set(key, owner.name);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  ownersByScope.set(scope, owners);
  return owners;
}

/**
 * The `entities` of a `defineDatabase({ entities: { key: Entity } })` call, the function named
 * directly or through a namespace (`db.defineDatabase`).
 * @param node - A node of a source file.
 * @returns Each key with the entity's identifier; none for any other node.
 */
function registeredEntities(node: ts.Node): readonly (readonly [string, string])[] {
  if (!ts.isCallExpression(node)) return [];
  const callee = node.expression;
  const name = ts.isPropertyAccessExpression(callee) ? callee.name : callee;
  if (!ts.isIdentifier(name) || name.text !== "defineDatabase") return [];
  const options = node.arguments[0];
  if (options === undefined || !ts.isObjectLiteralExpression(options)) return [];
  const entities = options.properties.find(
    (property): property is ts.PropertyAssignment =>
      ts.isPropertyAssignment(property) && property.name.getText() === "entities",
  )?.initializer;
  if (entities === undefined || !ts.isObjectLiteralExpression(entities)) return [];
  return entities.properties.flatMap((property) => {
    if (ts.isShorthandPropertyAssignment(property))
      return [[property.name.text, property.name.text] as const];
    if (ts.isPropertyAssignment(property) && ts.isIdentifier(property.initializer))
      return [
        [property.name.getText().replace(/^["']|["']$/gu, ""), property.initializer.text] as const,
      ];
    return [];
  });
}

/**
 * The public functions a service's `defineService` lists.
 * @param service - An exported service of the package.
 * @returns The functions' names.
 */
function publicFunctions(service: ExportedServiceScope): readonly string[] {
  const file = service.files.find(({ source }) =>
    source.fileName.replaceAll("\\", "/").endsWith(`${service.directory}/service.ts`),
  );
  if (file === undefined) return [];
  const names: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText() === "functions" &&
      ts.isArrayLiteralExpression(node.initializer)
    )
      for (const element of node.initializer.elements)
        if (ts.isStringLiteral(element)) names.push(element.text);
    ts.forEachChild(node, visit);
  };
  visit(file.source);
  return names;
}
