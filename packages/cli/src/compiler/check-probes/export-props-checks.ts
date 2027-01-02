/**
 * The rules of exported services that reach past one service (design D6 and D7, Labs): a required prop
 * without a `dev` value (a warning, as for hooks), a `context.props` or `relkit.props` read in a file
 * of no exported service, where it has no value, and a hook listed by a service other than the one
 * that declares it (`RELKIT_DEPENDENCY_PRIVATE`). Each reads syntax only and runs, like the other
 * exported-service rules, only when the type-check is planned.
 */
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";
import { contextFunctions } from "./export-env-reads.js";
import { exportOptions, listedEntries, propertyText } from "./export-service-syntax.js";
import {
  EXPORT_CODES,
  exportFinding,
  type ExportedServiceScope,
  type ExportScope,
} from "./export-scope.js";

/** A prop schema call that gives a value when the importer gives none. */
const OPTIONAL = /\.\s*(?:default|optional)\s*\(|\boptional\s*\(/u;

/**
 * Runs the rules that read more than one exported service's own files.
 * @param scope - The project's services.
 * @returns Their diagnostics; none in a project without `export.ts`.
 */
export function exportProjectFindings(scope: ExportScope): readonly Diagnostic[] {
  if (scope.services.size === 0) return [];
  return [
    ...[...scope.services.values()].flatMap((service) => devPropFindings(service, scope)),
    ...propsOutsideFindings(scope),
    ...hookPrivateFindings(scope),
  ];
}

/** Props without a default or `optional` that `dev.props` does not give. */
function devPropFindings(service: ExportedServiceScope, scope: ExportScope): readonly Diagnostic[] {
  const source = service.files.find(({ source }) =>
    source.fileName.endsWith(`${service.directory}/props.ts`),
  )?.source;
  const shape = source === undefined ? undefined : propsShape(source);
  if (source === undefined || shape === undefined) return [];
  const given = devProps(service.exportFile.source);
  if (given === undefined) return [];
  return shape.properties.flatMap((property) => {
    if (!ts.isPropertyAssignment(property)) return [];
    const name = propertyText(property.name);
    if (given.has(name) || OPTIONAL.test(property.initializer.getText(source))) return [];
    return [
      exportFinding(
        source,
        property,
        {
          code: EXPORT_CODES.devValue,
          severity: "warning",
          message: `The required prop ${name} of ${service.name} has no value in dev.props, so its handlers fail in its own project when they read props.`,
          suggestion: `Add ${name} to dev.props in export.ts, or give it a default in props.ts.`,
        },
        scope.projectRoot,
      ),
    ];
  });
}

/** The object literal of `export const props = s.object({ … })`. */
function propsShape(source: ts.SourceFile): ts.ObjectLiteralExpression | undefined {
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const declaration = statement.declarationList.declarations.find(
      (candidate) => ts.isIdentifier(candidate.name) && candidate.name.text === "props",
    );
    const call =
      declaration?.initializer === undefined ? undefined : unwrap(declaration.initializer);
    const shape = call !== undefined && ts.isCallExpression(call) ? call.arguments[0] : undefined;
    const literal = shape === undefined ? undefined : unwrap(shape);
    if (literal !== undefined && ts.isObjectLiteralExpression(literal)) return literal;
  }
  return undefined;
}

/** The names `dev.props` gives; undefined when it is not written as a literal. */
function devProps(source: ts.SourceFile): ReadonlySet<string> | undefined {
  const options = exportOptions(source);
  if (options === undefined) return undefined;
  const dev = field(options, "dev");
  if (dev === undefined) return new Set();
  const values = unwrap(dev);
  if (!ts.isObjectLiteralExpression(values)) return undefined;
  const props = field(values, "props");
  if (props === undefined) return new Set();
  const literal = unwrap(props);
  if (!ts.isObjectLiteralExpression(literal)) return undefined;
  return new Set(
    literal.properties.flatMap((property) =>
      property.name === undefined ? [] : [propertyText(property.name)],
    ),
  );
}

/** `props` read from a handler's context in a file of no exported service. */
function propsOutsideFindings(scope: ExportScope): readonly Diagnostic[] {
  const exported = [...scope.services.values()].map(({ directory }) => `${directory}/`);
  const source = `${scope.projectRoot.replaceAll("\\", "/")}/src/`;
  return [...scope.authored.files]
    .filter(([file]) => file.startsWith(source) && !exported.some((dir) => file.startsWith(dir)))
    .flatMap(([, { source: file }]) =>
      propsReads(file).map((node) =>
        exportFinding(
          file,
          node,
          {
            code: EXPORT_CODES.propsOutside,
            severity: "error",
            message:
              "This handler reads props outside every service with an export.ts. Only the handlers of an exported service receive props.",
            suggestion:
              "Move the handler into the exported service, or pass the value another way: an env var read from context.env, or a constant.",
          },
          scope.projectRoot,
        ),
      ),
    );
}

/**
 * Every read of `props` from a handler's context in a file: `context.props`, `context["props"]` and
 * `{ props }` destructured from the context parameter.
 * @param source - A parsed file.
 * @returns The nodes of the reads.
 */
export function propsReads(source: ts.SourceFile): readonly ts.Node[] {
  if (!source.text.includes("props")) return [];
  const found: ts.Node[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node))
      for (const { handler, position } of contextFunctions(node)) {
        const parameter = handler.parameters[position];
        if (parameter !== undefined) found.push(...readsOf(parameter.name, handler));
      }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The `props` reads of one context parameter. */
function readsOf(name: ts.BindingName, handler: ts.SignatureDeclaration): readonly ts.Node[] {
  if (ts.isObjectBindingPattern(name))
    return name.elements.filter(
      (element) => (element.propertyName ?? element.name).getText() === "props",
    );
  if (!ts.isIdentifier(name) || !("body" in handler) || handler.body === undefined) return [];
  const found: ts.Node[] = [];
  const visit = (node: ts.Node): void => {
    const read =
      (ts.isPropertyAccessExpression(node) && node.name.text === "props") ||
      (ts.isElementAccessExpression(node) &&
        ts.isStringLiteralLike(node.argumentExpression) &&
        node.argumentExpression.text === "props");
    if (read && ts.isIdentifier(node.expression) && node.expression.text === name.text)
      found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(handler.body);
  return found;
}

/** A hook listed by a service other than the one whose `export.ts` declares it. */
function hookPrivateFindings(scope: ExportScope): readonly Diagnostic[] {
  return [...scope.folders].flatMap(([service, files]) =>
    listedEntries({ files }, "hooks").flatMap((entry) => {
      const owner = entry.name.split(".")[0];
      if (owner === undefined || owner === service || !scope.services.has(owner)) return [];
      return [
        exportFinding(
          entry.source,
          entry.node,
          {
            code: EXPORT_CODES.dependencyPrivate,
            severity: "error",
            message: `${entry.owner} lists the hook ${entry.name}, which only service ${owner} can call. A hook is private to the service whose export.ts declares it.`,
            suggestion: `Call a function that ${owner} lists, and let that function call the hook.`,
          },
          scope.projectRoot,
        ),
      ];
    }),
  );
}
