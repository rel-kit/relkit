/** Writes a copy of an authored file with probes in it, which the project's compiler checks. */
import { dirname, join } from "node:path";
import ts from "../../typescript-parser.js";
import type { AuthoredSource } from "./authored-sources.js";
import type { ProbeQuestion } from "./event-scan.js";
import { specifier } from "./probe-builder.js";
import { PROBE_PRELUDE } from "./probe-prelude.js";
import { probePlacement } from "./probe-targets.js";

/** Text inserted at a position; `mark` is the offset of the probed `0` inside it. */
interface Insertion {
  readonly position: number;
  /** Order at one position: closing text first, then opening text from the outside in. */
  readonly rank: number;
  readonly text: string;
  readonly mark?: { readonly question: ProbeQuestion; readonly offset: number };
}

/** A probed copy: its text and the position of each question's probe. */
export interface ProbeCopy {
  readonly text: string;
  readonly positions: ReadonlyMap<string, { readonly line: number; readonly column: number }>;
}

/** Identifies the probe that answers a question; questions about one node share it. */
export const questionKey = ({ rule, node }: ProbeQuestion) => `${rule}:${node.pos}:${node.end}`;

/**
 * Renders the copy.
 * @param authored - File and its resolved imports.
 * @param questions - Type questions of the file.
 * @param directory - Absolute directory the copy is written into.
 * @param inside - True when bare specifiers resolve from the copy as they do from the file.
 * @returns The copy.
 */
export function probeCopy(
  authored: AuthoredSource,
  questions: readonly ProbeQuestion[],
  directory: string,
  inside: boolean,
): ProbeCopy {
  const { source } = authored;
  const replaced = replacements(authored, directory, inside);
  const raw = (start: number, end: number): string => {
    let text = "";
    let position = start;
    for (const entry of replaced) {
      if (entry.start < start || entry.end > end) continue;
      text += source.text.slice(position, entry.start) + entry.text;
      position = entry.end;
    }
    return neutral(text + source.text.slice(position, end));
  };
  const insertions: Insertion[] = [];
  const guarded = new Set<number>();
  const distinct = new Map(questions.map((question) => [questionKey(question), question]));
  for (const question of distinct.values())
    insertions.push(...insert(question, source, raw, guarded));
  for (const position of guarded) insertions.push({ position, rank: -4e7, text: "0, " });
  insertions.sort((left, right) => left.position - right.position || left.rank - right.rank);

  let text = /\.[cm]?jsx?$/u.test(source.fileName) ? "// @ts-check\n" : "";
  let position = 0;
  const marks: { readonly key: string; readonly offset: number }[] = [];
  for (const insertion of insertions) {
    text += raw(position, insertion.position);
    position = insertion.position;
    if (insertion.mark !== undefined)
      marks.push({
        key: questionKey(insertion.mark.question),
        offset: text.length + insertion.mark.offset,
      });
    text += insertion.text;
  }
  text += `${raw(position, source.text.length)}\nimport { __relkitHandler, __relkitReturn, __relkitTarget } from "./${PROBE_PRELUDE}.js";\nexport {};\n`;
  const starts = ts.createSourceFile("copy.ts", text, ts.ScriptTarget.Latest);
  return {
    text,
    positions: new Map(
      marks.map(({ key, offset }) => {
        const { line, character } = starts.getLineAndCharacterOfPosition(offset);
        return [key, { line: line + 1, column: character + 1 }];
      }),
    ),
  };
}

/** Writes one probe beside, around or after the node it asks about. */
function insert(
  question: ProbeQuestion,
  source: ts.SourceFile,
  raw: (start: number, end: number) => string,
  guarded: Set<number>,
): readonly Insertion[] {
  const { node } = question;
  const start = node.getStart(source);
  const { end } = node;
  const width = end - start;
  if (question.rule === "handler" || question.rule === "return") {
    const name = ts.isShorthandPropertyAssignment(node.parent) ? `${node.getText(source)}: ` : "";
    const probe = question.rule === "handler" ? "__relkitHandler" : "__relkitReturn";
    return [
      { position: start, rank: -width - 0.5, text: `${name}${probe}(` },
      { position: end, rank: -1e8 + width + 0.5, text: ", 0)", mark: { question, offset: 2 } },
    ];
  }
  const annotation = question.rule === "annotation";
  const call = annotation
    ? `__relkitReturn(null! as (${raw(start, end)}), 0)`
    : `__relkitTarget(${raw(start, end)}, 0)`;
  const mark = { question, offset: call.length - 2 };
  const placement = annotation ? "body" : probePlacement(node as ts.Expression);
  if (placement === "declaration") {
    const declaration = ancestor(node, ts.isVariableDeclaration);
    const text = `, __relkit${start} = `;
    return [
      {
        position: declaration.end,
        rank: -5e7 + start,
        text: `${text}${call}`,
        mark: { question, offset: text.length + mark.offset },
      },
    ];
  }
  if (placement === "body") {
    const body = bodyOf(node);
    if (ts.isBlock(body))
      return [
        {
          position: body.getStart(source) + 1,
          rank: -4.5e7,
          text: ` ${call};`,
          mark: { question, offset: mark.offset + 1 },
        },
      ];
    return [
      {
        position: body.getStart(source),
        rank: -(body.end - body.getStart(source)) - 0.7,
        text: `(${call}, `,
        mark: { question, offset: mark.offset + 1 },
      },
      { position: body.end, rank: -1e8 + (body.end - body.getStart(source)) + 0.7, text: ")" },
    ];
  }
  const statement = leadingStatement(node, start, source);
  if (statement) guarded.add(start);
  const prefix = placement === "shorthand" ? `${node.getText(source)}: (` : "(";
  return [
    {
      position: start,
      rank: -width,
      text: `${prefix}${call}, `,
      mark: { question, offset: prefix.length + mark.offset },
    },
    { position: end, rank: -1e8 + width, text: ")" },
  ];
}

/** True when the node starts an expression statement, where an opening `(` could continue the line before. */
function leadingStatement(node: ts.Node, start: number, source: ts.SourceFile): boolean {
  for (let parent = node.parent; parent !== undefined; parent = parent.parent) {
    if (ts.isSourceFile(parent) || parent.getStart(source) !== start) return false;
    if (ts.isExpressionStatement(parent)) return true;
  }
  return false;
}

function ancestor<Node extends ts.Node>(node: ts.Node, is: (node: ts.Node) => node is Node): Node {
  let parent = node.parent;
  while (!is(parent)) parent = parent.parent;
  return parent;
}

/** Body in which a parameter or loop variable is in scope. */
function bodyOf(node: ts.Node): ts.Node {
  for (let parent = node.parent; ; parent = parent.parent) {
    if (ts.isForOfStatement(parent) || ts.isForInStatement(parent)) return parent.statement;
    if (ts.isFunctionLike(parent) && "body" in parent && parent.body !== undefined)
      return parent.body as ts.Node;
  }
}

/** Removes compiler directives, which would hide or suppress the probes' errors. */
function neutral(text: string): string {
  return text.replaceAll(/@ts-(?=nocheck|ignore|expect-error)/gu, "@ts_");
}

/**
 * Lists the ranges a copy writes differently: module specifiers, seen from its own directory, and
 * global or module augmentations, which the original already makes.
 */
function replacements({ source, imports }: AuthoredSource, directory: string, inside: boolean) {
  const entries: { readonly start: number; readonly end: number; readonly text: string }[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isModuleDeclaration(node) &&
      ((node.flags & ts.NodeFlags.GlobalAugmentation) !== 0 || ts.isStringLiteral(node.name))
    ) {
      entries.push({ start: node.getStart(source), end: node.end, text: "" });
      return;
    }
    const literal = moduleSpecifier(node);
    if (literal !== undefined) {
      const local = literal.text.startsWith(".");
      const resolved = imports.get(literal.text);
      const target = resolved ?? (local ? join(dirname(source.fileName), literal.text) : undefined);
      if (target !== undefined && (local || !inside))
        entries.push({
          start: literal.getStart(source),
          end: literal.end,
          text: JSON.stringify(specifier(directory, target)),
        });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return entries;
}

/** The module specifier a node contains, when it is one. */
function moduleSpecifier(node: ts.Node): ts.StringLiteral | undefined {
  const literal =
    ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
      ? node.moduleSpecifier
      : ts.isExternalModuleReference(node)
        ? node.expression
        : ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)
          ? node.argument.literal
          : ts.isCallExpression(node) &&
              (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
                node.expression.getText() === "require")
            ? node.arguments[0]
            : undefined;
  return literal !== undefined && ts.isStringLiteral(literal) ? literal : undefined;
}
