/** The rules of the error-presentation guard, over one parsed source file. */
import * as ts from "relkit-typescript";
import type { PresentationRule, PresentationSite } from "./error-presentation.types.js";

const PRINTER = "packages/relkit/src/diagnostics/failure-printer/";
const ADVICE_LINE = /(?:^|\n)\s*(?:next|docs): /u;
const CODE_PREFIX = /^RELKIT_[A-Z_]+: /u;
const IO_WRITES: ReadonlySet<string> = new Set(["stdout", "stderr"]);
const CLACK = /from "@clack\/prompts"/u;
const CLACK_WRITES: ReadonlySet<string> = new Set([
  "message",
  "info",
  "success",
  "step",
  "warn",
  "warning",
  "error",
]);

/**
 * Finds the sites of one file. Server source that RelKit writes from a template string is parsed
 * and read like any other source, at the line of the template.
 * @param file - The path relative to the repository.
 * @param text - The source.
 * @returns The sites, in source order.
 */
export function presentationSites(file: string, text: string): readonly PresentationSite[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const sites: PresentationSite[] = [];
  const lineOf = (node: ts.Node) =>
    source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;

  const visit = (node: ts.Node): void => {
    for (const rule of brokenRules(node, file)) {
      sites.push({ file, line: lineOf(node), rule });
    }

    const generated = generatedSource(node);
    if (generated !== undefined) {
      const inner = presentationSites(file, generated);
      sites.push(...inner.map((site) => ({ ...site, line: lineOf(node) + site.line - 1 })));
    }

    ts.forEachChild(node, visit);
  };
  visit(source);

  return sites;
}

function brokenRules(node: ts.Node, file: string): readonly PresentationRule[] {
  return [
    ...(!file.startsWith(PRINTER) && isAdviceLine(node) ? (["advice-line"] as const) : []),
    ...(ts.isNewExpression(node) && raisesCodeInMessage(node)
      ? (["code-in-message"] as const)
      : []),
    ...(ts.isCallExpression(node) && (writesToTerminal(node) || promptsClack(node))
      ? (["terminal-write"] as const)
      : []),
    ...(ts.isCallExpression(node) && logsWithoutCode(node) ? (["uncoded-log"] as const) : []),
    ...(ts.isCatchClause(node) ? catchRules(node) : []),
  ];
}

function isAdviceLine(node: ts.Node): boolean {
  return isText(node) && ADVICE_LINE.test(node.text);
}

function isText(node: ts.Node): node is ts.StringLiteral | ts.TemplateLiteralLikeNode {
  return (
    (ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)) &&
    !isGenerated(node.text)
  );
}

function raisesCodeInMessage({ expression, arguments: values = [] }: ts.NewExpression): boolean {
  const [first] = values;

  return (
    ts.isIdentifier(expression) &&
    /(?:Error|Failure)$/u.test(expression.text) &&
    first !== undefined &&
    messageArguments(first).some((argument) => startsWithCode(argument))
  );
}

/** The message of `new Error(message)` and of `new TaggedError({ message })`. */
function messageArguments(argument: ts.Expression): readonly ts.Expression[] {
  if (!ts.isObjectLiteralExpression(argument)) {
    return [argument];
  }

  return argument.properties.flatMap((property) =>
    ts.isPropertyAssignment(property) && property.name.getText() === "message"
      ? [property.initializer]
      : [],
  );
}

function startsWithCode(expression: ts.Expression): boolean {
  if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
    return CODE_PREFIX.test(expression.text);
  } else if (ts.isTemplateExpression(expression)) {
    const { head, templateSpans } = expression;
    const [span] = templateSpans;
    const named = span !== undefined && /code/iu.test(span.expression.getText());

    return head.text === ""
      ? named && span.literal.text.startsWith(": ")
      : CODE_PREFIX.test(head.text);
  } else if (ts.isBinaryExpression(expression)) {
    return startsWithCode(expression.left);
  } else {
    return false;
  }
}

function writesToTerminal({ expression }: ts.CallExpression): boolean {
  if (!ts.isPropertyAccessExpression(expression)) {
    return false;
  }

  const owner = expression.expression.getText();
  const name = expression.name.text;

  return (
    owner === "console" ||
    (name === "write" && /^process\.std(?:out|err)$/u.test(owner)) ||
    (IO_WRITES.has(name) && /(?:^|\.)io$/u.test(owner))
  );
}

/** `cancel` and `log.*` are Clack's only in a file that imports it. */
function promptsClack(node: ts.CallExpression): boolean {
  const { expression } = node;
  if (!CLACK.test(node.getSourceFile().text)) {
    return false;
  }

  return ts.isPropertyAccessExpression(expression)
    ? expression.expression.getText() === "log" && CLACK_WRITES.has(expression.name.text)
    : ts.isIdentifier(expression) && expression.text === "cancel";
}

function logsWithoutCode(node: ts.CallExpression): boolean {
  const { expression } = node;

  return (
    ts.isPropertyAccessExpression(expression) &&
    expression.expression.getText() === "Effect" &&
    /^log(?:Warning|Error)$/u.test(expression.name.text) &&
    !namesCode(annotated(node))
  );
}

/** Whether a name in it is `code`; the word in a message is not one. */
function namesCode(node: ts.Node): boolean {
  return (
    (ts.isIdentifier(node) && node.text === "code") ||
    node.getChildren().some((child) => namesCode(child))
  );
}

/** The log with the `.pipe(Effect.annotateLogs(…))` or `Effect.annotateLogs(log, …)` around it. */
function annotated(node: ts.CallExpression): ts.Node {
  const { parent } = node;

  if (ts.isCallExpression(parent)) {
    return parent;
  } else {
    return ts.isPropertyAccessExpression(parent) ? parent.parent : node;
  }
}

function catchRules({ block, variableDeclaration }: ts.CatchClause): readonly PresentationRule[] {
  if (block.statements.length === 0) {
    return saysWhy(block) ? [] : ["empty-catch"];
  }

  const caught = variableDeclaration?.name.getText();
  let raises = false;
  let keeps = false;
  const visit = (node: ts.Node): void => {
    const makes = ts.isNewExpression(node) && /(?:Error|Failure)$/u.test(node.expression.getText());
    if (makes || ts.isThrowStatement(node)) {
      raises = true;
    }
    if (ts.isIdentifier(node) && node.text === caught) {
      keeps = true;
    }
    ts.forEachChild(node, visit);
  };
  visit(block);

  return raises && !keeps ? ["lost-cause"] : [];
}

/** A catch that goes on without the error says why in a comment, where the next reader looks. */
function saysWhy(block: ts.Block): boolean {
  return /\/\/ *\w|\/\*+\s*\w/u.test(block.getText());
}

/** Text that is itself source: it imports, declares or awaits, over several lines. */
function generatedSource(node: ts.Node): string | undefined {
  if (ts.isNoSubstitutionTemplateLiteral(node) && isGenerated(node.text)) {
    return node.text;
  } else if (ts.isTemplateExpression(node)) {
    const { head, templateSpans } = node;
    const text = [head.text, ...templateSpans.map(({ literal }) => `__value${literal.text}`)].join(
      "",
    );

    return isGenerated(text) ? text : undefined;
  } else {
    return undefined;
  }
}

function isGenerated(text: string): boolean {
  return text.includes("\n") && /^(?:import|export|const|if|try|await|function) ?/mu.test(text);
}
