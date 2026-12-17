/**
 * The environment rules of an exported service (design D5, Labs), from syntax. A package's variables
 * are inferred from the named reads `export-env-reads.ts` finds; this module reports what the
 * inference cannot carry: a computed read or `env` handed on whole
 * (`RELKIT_SERVICE_EXPORT_ENV_DYNAMIC`), `process.env` (`RELKIT_SERVICE_EXPORT_PROCESS_ENV`) and a read
 * of a variable the package's `defineEnv` does not declare (`RELKIT_SERVICE_EXPORT_ENV_UNDEFINED`).
 * The declared names come from every `defineEnv({ … })` of the project; one with a spread hides its
 * names, so no read is reported as undeclared then.
 */
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { unwrap } from "../event-source-diagnostics-support.js";
import { factoryName } from "../discovery/source-facts-syntax.js";
import { envReads } from "./export-env-reads.js";
import { propertyText } from "./export-service-syntax.js";
import { EXPORT_CODES, exportFinding, type ExportScope } from "./export-scope.js";

/** The variables an exported service reads by name, by service. */
export type ExportedVariables = ReadonlyMap<string, ReadonlySet<string>>;

/**
 * Reports the environment rules for every exported service of a project.
 * @param scope - The project's exported services.
 * @returns The diagnostics, and the variables each service reads by name.
 */
export function exportEnvFindings(scope: ExportScope): {
  readonly diagnostics: readonly Diagnostic[];
  readonly variables: ExportedVariables;
} {
  const diagnostics: Diagnostic[] = [];
  const variables = new Map<string, Set<string>>();
  if (scope.services.size === 0) return { diagnostics, variables };
  const declared = declaredVariables(scope);
  for (const service of scope.services.values()) {
    const read = new Set<string>();
    for (const { source } of service.files) {
      const reads = envReads(source);
      for (const node of reads.dynamic)
        diagnostics.push(finding(source, node, "envDynamic", scope.projectRoot));
      for (const { name, node } of reads.named) {
        read.add(name);
        if (declared !== undefined && !declared.has(name))
          diagnostics.push(undefinedFinding(source, node, name, scope.projectRoot));
      }
      for (const node of processEnvReads(source))
        diagnostics.push(finding(source, node, "processEnv", scope.projectRoot));
    }
    variables.set(service.name, read);
  }
  return { diagnostics, variables };
}

/** The texts of the two rules that need no name. */
const TEXTS = {
  envDynamic: {
    message:
      "This read of the environment has no fixed name, so RelKit cannot list the variable for importers.",
    suggestion:
      "Read each variable by name, such as context.env.MOYASAR_SECRET_KEY, and pass values, not env, to helpers.",
  },
  processEnv: {
    message: "An exported service reads process.env, which importers cannot see or rename.",
    suggestion:
      "Declare the variable in the package's defineEnv and read it as context.env.<NAME> in a handler.",
  },
} as const;

/** One diagnostic of a rule that needs no name. */
function finding(
  source: ts.SourceFile,
  node: ts.Node,
  rule: keyof typeof TEXTS,
  projectRoot: string,
): Diagnostic {
  return exportFinding(
    source,
    node,
    { code: EXPORT_CODES[rule], severity: "error", ...TEXTS[rule] },
    projectRoot,
  );
}

/** The diagnostic of a read the package does not declare. */
function undefinedFinding(
  source: ts.SourceFile,
  node: ts.Node,
  name: string,
  projectRoot: string,
): Diagnostic {
  return exportFinding(
    source,
    node,
    {
      code: EXPORT_CODES.envUndefined,
      severity: "error",
      message: `The service reads ${name}, which the package's defineEnv does not declare.`,
      suggestion: `Add ${name} to defineEnv with its kind, such as envVar.secret(), so importers know what to set.`,
    },
    projectRoot,
  );
}

/**
 * The names every `defineEnv({ … })` of the project declares.
 * @returns The names; undefined when a declaration hides its names behind a spread.
 */
function declaredVariables(scope: ExportScope): ReadonlySet<string> | undefined {
  const names = new Set<string>();
  let hidden = false;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && factoryName(node.expression) === "defineEnv") {
      const shape = node.arguments[0] === undefined ? undefined : unwrap(node.arguments[0]);
      if (shape === undefined || !ts.isObjectLiteralExpression(shape)) hidden = true;
      else
        for (const property of shape.properties) {
          if (ts.isSpreadAssignment(property) || property.name === undefined) hidden = true;
          else names.add(propertyText(property.name));
        }
    }
    ts.forEachChild(node, visit);
  };
  for (const { source } of scope.authored.files.values()) visit(source);
  return hidden ? undefined : names;
}

/** Every `process.env` in a file. */
function processEnvReads(source: ts.SourceFile): readonly ts.Node[] {
  const found: ts.Node[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAccessExpression(node) &&
      node.name.text === "env" &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "process"
    )
      found.push(node);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}
