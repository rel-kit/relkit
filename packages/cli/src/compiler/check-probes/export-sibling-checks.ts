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
 * Reads of a sibling's entity: `context.database.<key>` or `context.databases.<name>.<key>`.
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
      const owner =
        ts.isPropertyAccessExpression(node) && readsEntity(node)
          ? owners.get(node.name.text)
          : undefined;
      if (owner !== undefined && owner !== service.name && scope.services.has(owner)) {
        const functions = publicFunctions(scope.services.get(owner)!);
        found.push(
          exportFinding(
            source,
            node,
            {
              code: EXPORT_CODES.siblingEntity,
              severity: "error",
              message: `${service.name} reads ${(node as ts.PropertyAccessExpression).name.text}, an entity of its sibling ${owner}. An import sees only its own entities.`,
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
 * Whether an access reads an entity, as `<x>.database.<key>` or `<x>.databases.<name>.<key>`.
 * Element access and destructuring are not seen.
 * @param node - A property access.
 * @returns True for an entity read.
 */
function readsEntity(node: ts.PropertyAccessExpression): boolean {
  const target = node.expression;
  if (ts.isPropertyAccessExpression(target) && target.name.text === "database") return true;
  if (ts.isIdentifier(target) && target.text === "database") return true;
  return (
    ts.isPropertyAccessExpression(target) &&
    ts.isPropertyAccessExpression(target.expression) &&
    target.expression.name.text === "databases"
  );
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
 * The `entities` of a `defineDatabase({ entities: { key: Entity } })` call.
 * @param node - A node of a source file.
 * @returns Each key with the entity's identifier; none for any other node.
 */
function registeredEntities(node: ts.Node): readonly (readonly [string, string])[] {
  if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return [];
  if (node.expression.text !== "defineDatabase") return [];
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
