/** Plans the route-module rules of `routeModuleFindings` as type probes of one route module. */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { routePathParameters } from "../route-path-parameters.js";
import { ROUTE_MODULE_METHODS } from "../route-source-checks.js";
import { NAME_SLOTS } from "./probe-prelude.js";
import { routeExports } from "./route-exports.js";
import type { ProbeBuilder } from "./probe-builder.js";

/**
 * Adds one route module's probes.
 * @param source - Route module with parent nodes.
 * @param builder - Collects probe lines, findings and diagnostics.
 * @param contract - Whether the generated module contract is part of the check.
 */
export function planRouteModule(
  source: ts.SourceFile,
  builder: ProbeBuilder,
  contract: boolean,
): void {
  const at = (node: ts.Node, message: string): Diagnostic => {
    const point = source.getLineAndCharacterOfPosition(node.getStart(source));
    return createDiagnostic(
      {
        code: "RELKIT_ROUTE_MODULE_TYPE",
        severity: "error",
        message,
        file: source.fileName,
        line: point.line + 1,
        column: point.character + 1,
      },
      { projectRoot: builder.projectRoot },
    );
  };
  const none = at(source, "Route modules must export at least one named HTTP method.");
  const exports = routeExports(source);
  if (exports === undefined) {
    builder.diagnostics.push(none);
    return;
  }
  const parameters = routePathParameters(source.fileName);
  const module = builder.module(source.fileName, contract ? parameters : undefined);
  const unsupported = (name: string) =>
    `Route modules must export named HTTP methods; "${name}" is not a supported method.`;
  const line = (type: string, node: ts.Node, message: string, unless: readonly number[] = []) => {
    const probe = builder.line(type);
    builder.findings.push({ probe, unless, diagnostic: at(node, message), fallback: "" });
  };
  const method = (name: string, node: ts.Node, route: string, pathInput: string) => {
    const missing = parameters.map((parameter) => ({
      name: parameter,
      probe: builder.line(`${pathInput}, ${JSON.stringify(parameter)}>`),
    }));
    if (missing.length > 0)
      builder.pathInputs.push({
        parameters: missing,
        diagnostic: at(
          node,
          `Route ${name} infers path input {}, but the target function input schema does not declare it. Add the input field or define an explicit request mapping.`,
        ),
      });
    line(
      route,
      node,
      `Route export ${name} must be a typed route descriptor, not a method table, handler, or untyped value.`,
      missing.map(({ probe }) => probe),
    );
  };
  const named = (name: string, node: ts.Node) => {
    const literal = JSON.stringify(name);
    if (ROUTE_MODULE_METHODS.has(name))
      method(
        name,
        node,
        `RouteExport<${module.type}, ${literal}, ${module.contract}>`,
        `PathInput<${module.type}, ${literal}`,
      );
    else line(`NoValue<${module.type}, ${literal}>`, node, unsupported(name));
  };
  for (const { name, node } of exports.names) {
    if (name !== "default" && name !== "routes") {
      named(name, node);
      continue;
    }
    // `routes`, or earlier the default export, is a `defineServiceRoutes` map; each of its methods
    // is a route.
    const container = JSON.stringify(name);
    for (const entry of ROUTE_MODULE_METHODS)
      method(
        entry,
        node,
        `RouteMapEntry<${module.type}, "${entry}", ${container}>`,
        `MapPathInput<${module.type}, "${entry}", ${container}`,
      );
    for (let index = 0; index < (exports.serviceRouteMap ? 4 : NAME_SLOTS); index++)
      line(`MapName<${module.type}, ${index}, ${container}>`, node, unsupported("{}"));
  }
  if (exports.star) {
    const known = exports.names.map(({ name }) => name);
    for (const name of ROUTE_MODULE_METHODS) if (!known.includes(name)) named(name, source);
    const union = ["default", ...known].map((name) => JSON.stringify(name)).join(" | ");
    for (let index = 0; index < NAME_SLOTS; index++)
      line(`StarName<${module.type}, ${union}, ${index}>`, source, unsupported("{}"));
  }
  const probe = builder.line(`HasMethod<${module.type}>`);
  builder.findings.push({ probe, unless: [], diagnostic: none, fallback: "" });
}
