/**
 * Plans rule `task-job` from every source at once: which job files fold into their task's `job`
 * option (design D12) and why the others stay. A job folds only when it is the job its task
 * makes without it: its name is the task's export name and its ID is the task's ID, so the job's
 * name, durable ID and schedule IDs stay the same. Only services in the name form are planned,
 * where a task's ID can be read from its source.
 */
import { camelCaseSegment, descriptorWord } from "relkit/contracts";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import { literalText, propertyName } from "../code-edits.js";
import {
  dedent,
  importedNameUsed,
  importsOnly,
  literalOption,
  property,
  referencedBy,
  resolveImport,
} from "./task-job-source.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { descriptorExport, type DescriptorExport } from "./named-exports-source.js";
import { nameFormServiceFor } from "./name-form-source.js";
import { isRelkitModule } from "./rule-support.js";

/** Options a task's `job` takes; `name`, `id` and `task` come from the task. */
const MOVED = ["schedules", "admission", "client", "connection"];
const ALLOWED = new Set(["name", "id", "task", ...MOVED]);
const SOURCE = /\.[cm]?[jt]sx?$/;

/** A job file that folds into its task, or stays with the reason. */
export type TaskJobDecision =
  | { readonly kind: "fold"; readonly taskPath: string; readonly properties: readonly string[] }
  | { readonly kind: "leave"; readonly line: number; readonly reason: string };

/** The plan: decisions by job file, and the job options each task receives. */
export interface TaskJobPlan {
  readonly jobs: ReadonlyMap<string, TaskJobDecision>;
  readonly tasks: ReadonlyMap<string, readonly string[]>;
}

interface Parsed {
  readonly path: string;
  readonly source: CodeSource;
  readonly found: DescriptorExport;
  readonly options: ts.ObjectLiteralExpression;
}

const plans = new WeakMap<ReadonlyMap<string, string>, TaskJobPlan>();

/**
 * Plans every job file of the project, once per set of sources.
 * @param context - Rule context with every source.
 * @returns The plan.
 */
export function taskJobPlan(context: CodeRuleContext): TaskJobPlan {
  const cached = plans.get(context.sources);
  if (cached !== undefined) return cached;
  const parsed = new Map<string, Parsed>();
  for (const [path, text] of context.sources) {
    if (!SOURCE.test(path) || !/define(?:Job|Task)\b/.test(text)) continue;
    const source = parseCodeSource(path, text);
    const found = descriptorExport(source);
    const options = found?.call.arguments[0];
    if (found === undefined || found.from === "default" || options === undefined) continue;
    if (!ts.isObjectLiteralExpression(options)) continue;
    if (found.factory === "defineJob" || found.factory === "defineTask")
      parsed.set(path, { path, source, found, options });
  }
  const bound = new Map<string, { job: Parsed; task: Parsed }>();
  for (const job of parsed.values())
    if (job.found.factory === "defineJob") {
      const task = taskOf(job, parsed, context.sources);
      if (task !== undefined) bound.set(job.path, { job, task });
    }
  const jobs = new Map<string, TaskJobDecision>();
  const tasks = new Map<string, readonly string[]>();
  for (const { job, task } of bound.values()) {
    const decision = decide(job, task, bound, context.sources);
    if (decision === undefined) continue;
    jobs.set(job.path, decision);
    if (decision.kind === "fold") tasks.set(decision.taskPath, decision.properties);
  }
  const plan = { jobs, tasks };
  plans.set(context.sources, plan);
  return plan;
}

/** Decides one job bound to a task in the same name-form service. */
function decide(
  job: Parsed,
  task: Parsed,
  bound: ReadonlyMap<string, { job: Parsed; task: Parsed }>,
  sources: ReadonlyMap<string, string>,
): TaskJobDecision | undefined {
  const service = nameFormServiceFor(job.path, sources);
  if (service === undefined) return undefined;
  const reason =
    optionReason(job, task) ??
    identityReason(job, task, service) ??
    fileReason(job, task, bound, service, sources);
  if (reason !== undefined) {
    const start = job.found.call.getStart(job.source);
    const line = job.source.getLineAndCharacterOfPosition(start).line + 1;
    return { kind: "leave", line, reason };
  }
  const properties = movedOptions(job).map((found) => dedent(job.source, found));
  return { kind: "fold", taskPath: task.path, properties };
}

/** Why the job's options cannot move into its task, if they cannot. */
function optionReason(job: Parsed, task: Parsed): string | undefined {
  for (const property of job.options.properties) {
    const key =
      ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)
        ? propertyName(property.name)
        : undefined;
    if (key === undefined || !ALLOWED.has(key))
      return `Kept: the job has ${key ?? "a spread or computed option"}, which a task's job does not take.`;
  }
  if (property(task.options, "job") !== undefined) return "Kept: its task already has job.";
  const ignored = new Set([...factoryLocal(job), ...taskLocal(job)]);
  const used = importedNameUsed(job.source, movedOptions(job), ignored);
  if (used !== undefined)
    return `Kept: its options use ${used}, which the job file imports and the task file may not.`;
  return undefined;
}

/** Why the job is not the job its task makes, if it is not: another name or ID. */
function identityReason(job: Parsed, task: Parsed, service: string): string | undefined {
  const taskId = storedTaskId(task, service);
  const declaredName = literalOption(job.options, "name");
  const declaredId = literalOption(job.options, "id");
  if (taskId === null || declaredName === null || declaredId === null)
    return "Kept: its name, its id or its task's id is not a string literal.";
  const name = declaredName ?? defaultName(job, declaredId);
  const id = declaredId ?? name;
  const taskName = task.found.from;
  if (name !== taskName)
    return `Kept: its name "${name}" is not ${taskName}, the name of the job its task makes.`;
  if (id !== taskId)
    return `Kept: its id "${id}" is not ${taskId}, the ID of the job its task makes.`;
  return undefined;
}

/** A job's name when it declares none: the id's last segment, else the file's word. */
function defaultName(job: Parsed, declaredId: string | undefined): string {
  if (declaredId === undefined) return descriptorWord({ file: job.path });
  return camelCaseSegment(declaredId.split(".").at(-1) ?? declaredId);
}

/** Why the job file must stay as a file, if it must: other jobs, uses, or other statements. */
function fileReason(
  job: Parsed,
  task: Parsed,
  bound: ReadonlyMap<string, { job: Parsed; task: Parsed }>,
  service: string,
  sources: ReadonlyMap<string, string>,
): string | undefined {
  const others = [...bound.values()].filter((entry) => entry.task.path === task.path);
  if (others.length > 1) return "Kept: another job runs this task.";
  const reference = referencedBy(job.path, `${service}.${job.found.from}`, sources);
  if (reference !== undefined) return `Kept: ${reference} uses this job by its name.`;
  const binding = taskLocal(job)[0];
  const extra = job.source.statements.some(
    (statement) =>
      statement !== job.found.statement &&
      !(
        ts.isImportDeclaration(statement) &&
        (isRelkitModule(literalText(statement.moduleSpecifier) ?? "") ||
          importsOnly(statement, binding))
      ),
  );
  return extra ? "Kept: the file holds more than the job." : undefined;
}

/** The options that move into the task's `job`, in their written order. */
function movedOptions(job: Parsed): ts.ObjectLiteralElementLike[] {
  return MOVED.flatMap((key) => {
    const found = property(job.options, key);
    return found === undefined ? [] : [found];
  });
}

/** The local name of the job's factory, such as `defineJob`. */
function factoryLocal(job: Parsed): string[] {
  const callee = job.found.call.expression;
  return ts.isIdentifier(callee) ? [callee.text] : [];
}

/** The local name the job's `task` option reads, when it reads an imported binding. */
function taskLocal(job: Parsed): string[] {
  const value = property(job.options, "task");
  if (value === undefined || !ts.isPropertyAssignment(value)) return [];
  return ts.isIdentifier(value.initializer) ? [value.initializer.text] : [];
}

/** The task a job runs, by `"service.exportName"` or by an imported binding. */
function taskOf(
  job: Parsed,
  parsed: ReadonlyMap<string, Parsed>,
  sources: ReadonlyMap<string, string>,
): Parsed | undefined {
  const value = property(job.options, "task");
  if (value === undefined || !ts.isPropertyAssignment(value)) return undefined;
  const service = nameFormServiceFor(job.path, sources);
  const name = literalText(value.initializer);
  const tasks = [...parsed.values()].filter((entry) => entry.found.factory === "defineTask");
  if (name !== undefined) {
    const [owner, exportName] = name.split(".");
    if (owner !== service || exportName === undefined) return undefined;
    return tasks.find(
      (task) =>
        task.found.from === exportName && nameFormServiceFor(task.path, sources) === service,
    );
  }
  if (!ts.isIdentifier(value.initializer)) return undefined;
  const local = value.initializer.text;
  for (const statement of job.source.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    const element =
      bindings !== undefined && ts.isNamedImports(bindings)
        ? bindings.elements.find((entry) => entry.name.text === local)
        : undefined;
    const target = resolveImport(job.path, literalText(statement.moduleSpecifier) ?? "", sources);
    if (element === undefined || target === undefined) continue;
    const imported = (element.propertyName ?? element.name).text;
    return tasks.find((task) => task.path === target && task.found.from === imported);
  }
  return undefined;
}

/** A task's stored ID in a name-form service; null when its `id` is not a literal. */
function storedTaskId(task: Parsed, service: string): string | null {
  const id = literalOption(task.options, "id");
  if (id === null) return null;
  if (id === undefined) return `${service}.${descriptorWord({ file: task.path })}`;
  return id.includes(".") ? id : `${service}.${id}`;
}
