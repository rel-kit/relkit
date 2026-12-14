/**
 * Rule `task-job`: a job file that is the job its task makes (design D12) folds into the task's
 * `job` option, and the file is removed. The job keeps its name and durable ID, so its runs and
 * schedules are reached as before. A job whose name or id differs, or that other code lists or
 * imports, stays, and the rule says why. The plan is read from every source at once, so the task
 * file and the job file agree in each pass.
 */
import { codeSyntax as ts, parseCodeSource } from "../code-parser.js";
import {
  appendProperty,
  applyTextEdits,
  indentOf,
  propertyName,
  type TextEdit,
} from "../code-edits.js";
import type { CodeRule } from "../code-migration.types.js";
import { descriptorExport } from "./named-exports-source.js";
import { taskJobPlan } from "./task-job-plan.js";

export const taskJobRule: CodeRule = {
  id: "task-job",
  summary: "Fold a job file into its task's job option when it is the job the task makes",
  guide: "task-job",
  appliesTo: (path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file, context) => {
    if (!/define(?:Job|Task)\b/.test(file.text)) return { text: file.text, findings: [] };
    const plan = taskJobPlan(context);
    const decision = plan.jobs.get(file.path);
    if (decision?.kind === "fold") return { text: file.text, findings: [], removed: true };
    if (decision?.kind === "leave")
      return {
        text: file.text,
        findings: [
          { file: file.path, line: decision.line, rule: "task-job", message: decision.reason },
        ],
      };
    const properties = plan.tasks.get(file.path);
    // A job with no options to move is the task's implicit job as it stands: the task needs no `job`.
    if (properties === undefined || properties.length === 0)
      return { text: file.text, findings: [] };
    return { text: withJob(file.path, file.text, properties), findings: [] };
  },
};

/**
 * Writes `job: { … }` into a task's options, before its handler when it has one.
 * @param path - The task file.
 * @param text - Its current text.
 * @param properties - The job's options, without indentation.
 * @returns The new text; unchanged when the task has `job` already or is not found.
 */
function withJob(path: string, text: string, properties: readonly string[]): string {
  const source = parseCodeSource(path, text);
  const options = descriptorExport(source)?.call.arguments[0];
  if (options === undefined || !ts.isObjectLiteralExpression(options)) return text;
  const named = (key: string) =>
    options.properties.find(
      (entry) =>
        entry.name !== undefined && ts.isIdentifier(entry.name) && propertyName(entry.name) === key,
    );
  if (named("job") !== undefined) return text;
  const handler = named("handler");
  const anchor = handler ?? options.properties.at(-1);
  const indent = anchor === undefined ? "  " : indentOf(source, anchor);
  const inner = properties
    .map((property) => `${indent}  ${property.replaceAll("\n", `\n${indent}  `)},`)
    .join("\n");
  const job = `job: {\n${inner}\n${indent}}`;
  const edit: TextEdit =
    handler === undefined
      ? appendProperty(source, options, job)
      : {
          start: handler.getStart(source),
          end: handler.getStart(source),
          text: `${job},\n${indent}`,
        };
  return applyTextEdits(text, [edit]);
}
