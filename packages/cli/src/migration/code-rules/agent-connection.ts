/**
 * Rule `agent-connection`: an agent names its `providers.ai` entry with `connection` (design D24).
 * In a `defineAgent` call that names no `connection`, `model: "smart"` becomes
 * `connection: "smart"` and `model: "smart:gpt-5-mini"` becomes
 * `connection: "smart", model: "gpt-5-mini"`; the descriptor keeps the same selector, so the agent
 * runs on the same entry and model. A `model` that is not a string, and an agent whose adapter has
 * its own model, are left as they are.
 */
import { runtimeHasModel } from "../../compiler/check-probes/agent-model-deprecation.js";
import { codeSyntax as ts, parseCodeSource } from "../code-parser.js";
import { applyTextEdits, objectProperty, replaceNode, type TextEdit } from "../code-edits.js";
import type { CodeRule } from "../code-migration.types.js";
import { defineCalls, relkitLocals } from "./rule-support.js";

export const agentConnectionRule: CodeRule = {
  id: "agent-connection",
  summary: "Name an agent's model entry with connection",
  guide: "agent-connection",
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file) => {
    if (!/\bdefineAgent\b/.test(file.text)) return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const edits: TextEdit[] = [];
    for (const { options } of defineCalls(source, relkitLocals(source, "defineAgent"))) {
      const model = objectProperty(options, "model");
      if (model === undefined || !ts.isPropertyAssignment(model)) continue;
      if (objectProperty(options, "connection") !== undefined) continue;
      if (runtimeHasModel(options)) continue;
      const value = model.initializer;
      if (!ts.isStringLiteral(value) && !ts.isNoSubstitutionTemplateLiteral(value)) continue;
      const quote = value.getText(source)[0] ?? '"';
      const [entry, name] = value.text.split(":", 2);
      const text =
        name === undefined
          ? `connection: ${quote}${entry}${quote}`
          : `connection: ${quote}${entry}${quote}, model: ${quote}${name}${quote}`;
      edits.push(replaceNode(source, model, text));
    }
    return { text: applyTextEdits(file.text, edits), findings: [] };
  },
};
