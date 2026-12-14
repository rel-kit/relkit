/**
 * Rule `check-levels`: `check.unusedErrors` takes a level (design D14). The earlier boolean is
 * rewritten to the level it already behaves as, `true` to `"warn"` and `false` to `"off"`, in
 * the `check` of every `defineApp` call, so nothing the check reports changes.
 */
import { codeSyntax as ts, parseCodeSource } from "../code-parser.js";
import { applyTextEdits, objectProperty, replaceNode, type TextEdit } from "../code-edits.js";
import type { CodeRule } from "../code-migration.types.js";
import { defineCalls, relkitLocals } from "./rule-support.js";

export const checkLevelsRule: CodeRule = {
  id: "check-levels",
  summary: "Write check.unusedErrors as a level instead of a boolean",
  guide: "check-levels",
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file) => {
    const source = parseCodeSource(file.path, file.text);
    const edits: TextEdit[] = [];
    for (const { options } of defineCalls(source, relkitLocals(source, "defineApp"))) {
      const check = objectProperty(options, "check");
      if (check === undefined || !ts.isPropertyAssignment(check)) continue;
      if (!ts.isObjectLiteralExpression(check.initializer)) continue;
      const rule = objectProperty(check.initializer, "unusedErrors");
      if (rule === undefined || !ts.isPropertyAssignment(rule)) continue;
      const value = rule.initializer.kind;
      if (value === ts.SyntaxKind.TrueKeyword)
        edits.push(replaceNode(source, rule.initializer, '"warn"'));
      else if (value === ts.SyntaxKind.FalseKeyword)
        edits.push(replaceNode(source, rule.initializer, '"off"'));
    }
    return { text: applyTextEdits(file.text, edits), findings: [] };
  },
};
