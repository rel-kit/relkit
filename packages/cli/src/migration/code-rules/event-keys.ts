/**
 * Rule `event-keys`: a channel's event key with `-`, `_` or `.` (design D25). Listeners and replay
 * are keyed by the event key, so the rule keeps it and lists it, unless `--accept-identity-change`
 * is given. Then it writes the camelCase key in the channel's `events`, in every
 * `.trigger(params, "status.changed", …)` and in the `on` handlers of `useChannel` and
 * `useRealtime`. Keys are matched by their text across the project.
 */
import { camelCaseSegment } from "relkit/contracts";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import {
  applyTextEdits,
  findingAt,
  literalText,
  objectProperty,
  propertyName,
  replaceNode,
  walk,
  type TextEdit,
} from "../code-edits.js";
import { namedImports } from "../code-imports.js";
import type { CodeFinding, CodeRule, CodeRuleContext } from "../code-migration.types.js";
import { defineCalls, relkitLocals } from "./rule-support.js";

const RULE = "event-keys";
const CLIENT_HOOKS = new Set(["useChannel", "useRealtime"]);
const invented = (key: string) => /[-_.]/.test(key);

export const eventKeysRule: CodeRule = {
  id: RULE,
  summary: "Write channel event keys in camelCase (with --accept-identity-change)",
  guide: RULE,
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file, context) => {
    if (!/[-_.]/.test(file.text)) return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    const project = context.acceptIdentityChange === true ? projectKeys(context) : undefined;
    for (const events of channelEvents(source))
      for (const property of events.properties) {
        const key = property.name === undefined ? undefined : propertyName(property.name);
        if (key === undefined || !invented(key) || property.name === undefined) continue;
        const word = camelCaseSegment(key);
        if (project === undefined || objectProperty(events, word) !== undefined) {
          findings.push(findingAt(source, property, RULE, keptMessage(key, word)));
          continue;
        }
        if (project.kept.has(key)) {
          findings.push(findingAt(source, property, RULE, sharedMessage(key, word)));
          continue;
        }
        edits.push(replaceNode(source, property.name, word));
      }
    if (project !== undefined) edits.push(...usageEdits(source, project.renamed));
    return { text: applyTextEdits(file.text, edits), findings };
  },
};

function keptMessage(key: string, word: string): string {
  return `The event key "${key}" stays: listeners and replay are keyed by it. Run relkit migrate --accept-identity-change to rename it to ${word} in the channel and every trigger and client call.`;
}

function sharedMessage(key: string, word: string): string {
  return `The event key "${key}" stays: another channel keeps the same key, and triggers and client calls are matched by its text, so renaming it here would rename theirs too. Rename it to ${word} by hand.`;
}

/** The `events` object of every `defineChannel` call of the file. */
function channelEvents(source: CodeSource): ts.ObjectLiteralExpression[] {
  return defineCalls(source, relkitLocals(source, "defineChannel")).flatMap(({ options }) => {
    const events = objectProperty(options, "events");
    return events !== undefined &&
      ts.isPropertyAssignment(events) &&
      ts.isObjectLiteralExpression(events.initializer)
      ? [events.initializer]
      : [];
  });
}

/** The event keys of the project's channels, split by whether some channel keeps them. */
interface ProjectKeys {
  /** Keys every channel that declares them renames; uses of these are rewritten. */
  readonly renamed: ReadonlySet<string>;
  /** Keys some channel keeps, because its camelCase key exists there; no channel renames these. */
  readonly kept: ReadonlySet<string>;
}

/**
 * Reads the event keys of every source's channels. A key one channel keeps is dropped from the
 * renamed set, since triggers and client calls are matched by text and cannot tell channels apart.
 * @param context - Rule context with every project source.
 * @returns The renamed and kept keys.
 */
function projectKeys(context: CodeRuleContext): ProjectKeys {
  const renamed = new Set<string>();
  const kept = new Set<string>();
  for (const [path, text] of context.sources) {
    if (!text.includes("defineChannel")) continue;
    for (const events of channelEvents(parseCodeSource(path, text)))
      for (const property of events.properties) {
        const key = property.name === undefined ? undefined : propertyName(property.name);
        if (key === undefined || !invented(key)) continue;
        const keeps = objectProperty(events, camelCaseSegment(key)) !== undefined;
        (keeps ? kept : renamed).add(key);
      }
  }
  for (const key of kept) renamed.delete(key);
  return { renamed, kept };
}

/** Renames the keys in `.trigger(params, key, …)` and in the `on` handlers of client hooks. */
function usageEdits(source: CodeSource, keys: ReadonlySet<string>): TextEdit[] {
  if (keys.size === 0) return [];
  const hooks = new Set(
    namedImports(source, (module) => module.startsWith("@relkit/client"))
      .filter((entry) => CLIENT_HOOKS.has(entry.imported))
      .map((entry) => entry.local),
  );
  const edits: TextEdit[] = [];
  walk(source, (node) => {
    if (!ts.isCallExpression(node)) return;
    const callee = node.expression;
    if (ts.isPropertyAccessExpression(callee) && callee.name.text === "trigger") {
      const event = node.arguments[1];
      const key = literalText(event);
      if (event !== undefined && key !== undefined && keys.has(key)) {
        const quote = event.getText(source)[0] ?? '"';
        edits.push(replaceNode(source, event, `${quote}${camelCaseSegment(key)}${quote}`));
      }
      return;
    }
    if (!ts.isIdentifier(callee) || !hooks.has(callee.text)) return;
    const options = node.arguments.find(ts.isObjectLiteralExpression);
    const on = options === undefined ? undefined : objectProperty(options, "on");
    if (on === undefined || !ts.isPropertyAssignment(on)) return;
    if (!ts.isObjectLiteralExpression(on.initializer)) return;
    for (const handler of on.initializer.properties) {
      const key = handler.name === undefined ? undefined : propertyName(handler.name);
      if (handler.name !== undefined && key !== undefined && keys.has(key))
        edits.push(replaceNode(source, handler.name, camelCaseSegment(key)));
    }
  });
  return edits;
}
