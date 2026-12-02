/**
 * Finds the expressions whose types the event-source rules read, from one file's syntax. It
 * mirrors `eventSourceDiagnosticsEffect`: the same nodes, codes, messages and order, with each
 * type question left to a probe.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";
import { NORMALIZE_CODES } from "../normalize-codes.js";
import type { AuthoredSource, AuthoredSources } from "./authored-sources.js";
import { calledFactory } from "./factory-names.js";
import { isProbed } from "./probe-targets.js";

/** A probe of one node: an event-only target, a handler value, or what a handler returns. */
export interface ProbeQuestion {
  readonly rule: "target" | "handler" | "return" | "annotation";
  readonly node: ts.Expression | ts.TypeNode;
}

/** Diagnostic of a handler that succeeds with a value, read from any of its parts. */
export interface HandlerQuestion {
  readonly parts: readonly ProbeQuestion[];
  readonly diagnostic: Diagnostic;
}

/** A value that must not be an event-only function. */
export interface TargetQuestion {
  readonly node: ts.Expression;
  /** Enclosing questions of the same call; one that is reported hides this one. */
  readonly within: readonly ts.Expression[];
  readonly diagnostic: Diagnostic;
  /** Shown for a target whose id is not a literal. */
  readonly fallback: string;
}

/**
 * Scans one authored file.
 * @param authored - File and its resolved imports.
 * @param sources - Every authored file.
 * @param projectRoot - Absolute project root for portable source paths.
 * @returns Diagnostics that need no types, and the type questions.
 */
export function scanEventSource(
  authored: AuthoredSource,
  sources: AuthoredSources,
  projectRoot: string,
): {
  readonly diagnostics: readonly Diagnostic[];
  readonly targets: readonly TargetQuestion[];
  readonly handlers: readonly HandlerQuestion[];
} {
  const { source } = authored;
  const diagnostics: Diagnostic[] = [];
  const targets: TargetQuestion[] = [];
  const handlers: HandlerQuestion[] = [];
  const located = (node: ts.Node, code: string, message: string, suggestion: string) => {
    const point = source.getLineAndCharacterOfPosition(node.getStart(source));
    return createDiagnostic(
      {
        code,
        severity: "error",
        message,
        suggestion,
        file: source.fileName,
        line: point.line + 1,
        column: point.character + 1,
      },
      { projectRoot },
    );
  };
  const target = (
    node: ts.Expression,
    at: ts.Node,
    within: readonly ts.Expression[],
    message: string,
    suggestion: string,
  ) =>
    targets.push({
      node,
      within,
      diagnostic: located(at, NORMALIZE_CODES.eventOnlyTarget, message, suggestion),
      fallback: node.getText(source),
    });
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (
        ts.isPropertyAccessExpression(callee) &&
        ["invoke", "asTool"].includes(callee.name.text)
      ) {
        const value = unwrap(callee.expression);
        if (isProbed(value))
          target(
            value,
            callee,
            [],
            `Event-only function "{}" cannot use .${callee.name.text}().`,
            "Publish its event, or target a callable defineFunction instead.",
          );
      }
      const name = calledFactory(callee, authored, sources);
      const options = node.arguments[0] && unwrap(node.arguments[0]);
      if (options && ts.isObjectLiteralExpression(options)) {
        const id = field(options, "id")?.getText(source) ?? name;
        if (name === "defineEventFunction") {
          for (const key of ["input", "output", "tool", "trigger"]) {
            const invalid = field(options, key);
            if (invalid)
              diagnostics.push(
                located(
                  invalid,
                  NORMALIZE_CODES.eventFunctionOption,
                  `Event function ${id} cannot declare ${key}.`,
                  "Remove the option; input comes from the event and successful output is void.",
                ),
              );
          }
          const handler = field(options, "handler");
          if (handler)
            handlers.push({
              parts: handlerParts(handler),
              diagnostic: located(
                handler,
                NORMALIZE_CODES.eventFunctionResult,
                `Event function ${id} has a non-void successful handler result.`,
                "Return void on success; use declared errors for failures.",
              ),
            });
        }
        if (["defineRoute", "defineTool", "defineService", "defineAgent"].includes(name)) {
          const check = (item: ts.Node, within: readonly ts.Expression[]): void => {
            // Types are not read: nothing in them is a value a factory could target.
            if (ts.isTypeNode(item)) return;
            if (ts.isPropertyAssignment(item)) {
              check(item.initializer, within);
              return;
            }
            let inner = within;
            if (ts.isExpression(item)) {
              const value = unwrap(item);
              if (isProbed(value)) {
                target(
                  value,
                  item,
                  within,
                  `${name} ${id} cannot target event-only function "{}".`,
                  "Target a callable defineFunction instead.",
                );
                inner = [...within, value];
              }
            }
            ts.forEachChild(item, (child) => check(child, inner));
          };
          check(options, []);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { diagnostics, targets, handlers };
}

/**
 * Lists what decides a handler's result. A function written in place keeps its parameter types
 * only where it stands, so its return values are probed inside it; any other handler is a value.
 */
function handlerParts(handler: ts.Expression): readonly ProbeQuestion[] {
  let written = handler;
  while (ts.isParenthesizedExpression(written)) written = written.expression;
  if (
    !(ts.isArrowFunction(written) || ts.isFunctionExpression(written)) ||
    written.asteriskToken !== undefined
  )
    return [{ rule: "handler", node: handler }];
  if (written.type !== undefined) return [{ rule: "annotation", node: written.type }];
  if (!ts.isBlock(written.body)) return [{ rule: "return", node: written.body }];
  const parts: ProbeQuestion[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) return;
    if (ts.isReturnStatement(node) && node.expression !== undefined)
      parts.push({ rule: "return", node: node.expression });
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(written.body, visit);
  return parts;
}
