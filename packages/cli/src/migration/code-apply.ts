/**
 * Runs the ordered codemod rules over a set of project files, purely in memory. Source files
 * go through every rule that applies; Markdown and MDX guidance go through the rules marked
 * `markdown`, one TypeScript code fence at a time, with finding lines mapped back to the
 * document. The result lists only files whose text changed, files rules created, and every
 * finding, which the planner turns into a preview and the transaction into a write.
 */
import type {
  CodeChange,
  CodeFile,
  CodeFinding,
  CodeRule,
  CodeRuleContext,
} from "./code-migration.types.js";

const fence =
  /^([ \t]*)(```|~~~)(ts|tsx|typescript|js|jsx|javascript)\b[^\n]*\n([\s\S]*?)\n\1\2[ \t]*$/gm;

/** Passes after which a migration that still changes files is reported as not settling. */
const MAX_PASSES = 5;

/**
 * Applies every rule to every file, then again over the result until a pass changes nothing,
 * so one run reaches what repeated runs would: a rule that plans from other files (such as
 * `service-name-lists`) sees what the rules before it wrote. Each pass gets fresh `sources`.
 * @param files - Authored files with their current text.
 * @param context - Read-only project facts.
 * @param rules - Rules in run order.
 * @returns Changed and created files against the original text, and the findings of the last
 *   pass plus those of each rule that changed a file in an earlier pass, sorted by file and line.
 */
export function applyCodeRules(
  files: readonly CodeFile[],
  context: CodeRuleContext,
  rules: readonly CodeRule[],
): { changes: CodeChange[]; findings: CodeFinding[] } {
  const original = new Map(files.map((file) => [file.path, file.text]));
  const merged = new Map<string, CodeChange>();
  const earlier: CodeFinding[] = [];
  let current = files;
  let currentContext = context;
  for (let pass = 1; ; pass++) {
    const result = applyPass(current, currentContext, rules);
    if (result.changes.length === 0 || pass === MAX_PASSES) {
      const findings = [...earlier, ...result.findings];
      for (const change of result.changes) merge(merged, original, change);
      if (result.changes.length > 0)
        findings.push({
          file: result.changes[0]!.path,
          line: 1,
          rule: "migrate",
          code: "RELKIT_MIGRATE_UNSETTLED",
          message: `The rules still changed files after ${MAX_PASSES} passes.`,
        });
      const changes = [...merged.values()].filter(isChange);
      changes.sort((left, right) => left.path.localeCompare(right.path));
      const unique = [
        ...new Map(findings.map((f) => [`${f.file}:${f.line}:${f.rule}:${f.message}`, f])).values(),
      ];
      const order = new Map(rules.map((rule, index) => [rule.id, index]));
      const rank = (finding: CodeFinding) => order.get(finding.rule) ?? rules.length;
      unique.sort(
        (left, right) =>
          left.file.localeCompare(right.file) || left.line - right.line || rank(left) - rank(right),
      );
      return { changes, findings: unique };
    }
    const changedBy = new Map(result.changes.map((change) => [change.path, new Set(change.rules)]));
    earlier.push(...result.findings.filter((f) => changedBy.get(f.file)?.has(f.rule) === true));
    for (const change of result.changes) merge(merged, original, change);
    const texts = new Map(current.map((file) => [file.path, file.text]));
    for (const change of result.changes)
      if (change.removed === true) texts.delete(change.path);
      else texts.set(change.path, change.after);
    current = [...texts].map(([path, text]) => ({ path, text }));
    const sources = new Map([...texts].filter(([path]) => /\.[cm]?[jt]sx?$/.test(path)));
    currentContext = { ...context, sources };
  }
}

/**
 * Whether a merged change still changes the project. A removal counts when the file existed, even
 * empty; a file one pass created and a later one removed is no change at all.
 */
function isChange(change: CodeChange): boolean {
  if (change.removed === true) return change.before !== undefined;
  return change.after !== change.before;
}

/** Folds one pass's change into the running changes, keeping the original text as `before`. */
function merge(merged: Map<string, CodeChange>, original: Map<string, string>, change: CodeChange) {
  const previous = merged.get(change.path);
  const rules = [...new Set([...(previous?.rules ?? []), ...change.rules])];
  merged.set(change.path, {
    path: change.path,
    before: original.get(change.path),
    after: change.after,
    rules,
    ...(change.removed === true ? { removed: true } : {}),
  });
}

/**
 * Applies every rule to every file once.
 * @param files - Authored files with their current text.
 * @param context - Read-only project facts.
 * @param rules - Rules in run order.
 * @returns Changed and created files, and findings sorted by file and line.
 */
function applyPass(
  files: readonly CodeFile[],
  context: CodeRuleContext,
  rules: readonly CodeRule[],
): { changes: CodeChange[]; findings: CodeFinding[] } {
  const changes: CodeChange[] = [];
  const findings: CodeFinding[] = [];
  const existing = new Set(files.map((file) => file.path));
  for (const file of files) {
    const markdown = /\.mdx?$/.test(file.path);
    const result = markdown
      ? applyToFences(
          file,
          context,
          rules.filter((rule) => rule.markdown === true),
        )
      : applyToSource(file, context, rules);
    findings.push(...result.findings);
    if (result.removed)
      changes.push({
        path: file.path,
        before: file.text,
        after: "",
        rules: result.rules,
        removed: true,
      });
    else if (result.text !== file.text)
      changes.push({ path: file.path, before: file.text, after: result.text, rules: result.rules });
    for (const created of result.created) {
      if (existing.has(created.path) || changes.some((change) => change.path === created.path)) {
        findings.push({
          file: created.path,
          line: 1,
          rule: created.rule,
          message: "The file this rule creates already exists.",
        });
        continue;
      }
      changes.push({
        path: created.path,
        before: undefined,
        after: created.text,
        rules: [created.rule],
      });
    }
  }
  changes.sort((left, right) => left.path.localeCompare(right.path));
  findings.sort((left, right) => left.file.localeCompare(right.file) || left.line - right.line);
  return { changes, findings };
}

/**
 * Runs rules over one source file in order, each seeing the previous rule's output.
 * @param file - Source file.
 * @param context - Project facts.
 * @param rules - Rules in run order.
 * @returns Final text, rules that changed it, created files and findings.
 */
function applyToSource(file: CodeFile, context: CodeRuleContext, rules: readonly CodeRule[]) {
  let text = file.text;
  const changed: string[] = [];
  const findings: CodeFinding[] = [];
  const created: (CodeFile & { rule: string })[] = [];
  for (const rule of rules) {
    if (!rule.appliesTo(file.path)) continue;
    const result = rule.apply({ path: file.path, text }, context);
    findings.push(...result.findings);
    for (const entry of result.created ?? []) created.push({ ...entry, rule: rule.id });
    if (result.text !== text || (result.created?.length ?? 0) > 0 || result.removed === true)
      changed.push(rule.id);
    text = result.text;
    if (result.removed === true) return { text, rules: changed, findings, created, removed: true };
  }
  return { text, rules: changed, findings, created, removed: false };
}

/**
 * Runs Markdown-safe rules over each TypeScript code fence of a document.
 * @param file - Markdown or MDX document.
 * @param context - Project facts.
 * @param rules - Rules marked `markdown`.
 * @returns The document with rewritten fences and findings at document lines.
 */
function applyToFences(file: CodeFile, context: CodeRuleContext, rules: readonly CodeRule[]) {
  const findings: CodeFinding[] = [];
  const changed = new Set<string>();
  let index = 0;
  const text = file.text.replace(
    fence,
    (
      block: string,
      _indent: string,
      _marker: string,
      language: string,
      body: string,
      offset: number,
    ) => {
      const extension = /x$/.test(language) ? "tsx" : "ts";
      const virtual = `${file.path}.block-${index++}.${extension}`;
      const result = applyToSource({ path: virtual, text: body }, context, rules);
      const firstLine = file.text.slice(0, offset).split("\n").length + 1;
      for (const finding of result.findings)
        findings.push({ ...finding, file: file.path, line: finding.line + firstLine - 1 });
      for (const rule of result.rules) changed.add(rule);
      if (result.text === body) return block;
      // The block is the opening line, the body, then the closing fence line.
      const head = block.slice(0, block.indexOf("\n") + 1);
      return head + result.text + block.slice(head.length + body.length);
    },
  );
  return { text, rules: [...changed], findings, created: [], removed: false };
}
