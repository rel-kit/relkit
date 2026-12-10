/** Renders the progress file. Pure: the same changes always give the same text. */
import type { ChangeProgress, Criterion, ProgressPhase, ProgressTask } from "./progress.types.js";

/** The changes the file always lists, in this order, also after they are archived. */
export const TRACKED_CHANGES: readonly string[] = [
  "measure-core-and-promote-realtime",
  "promote-agent-adapters",
  "meet-1-0-criteria",
  "stabilize-database",
  "release-1-0",
];

/** The 1.0 criteria of the versioning page and the phases that close each one. */
export const CRITERIA: readonly Criterion[] = [
  {
    name: "Railway newcomer test passes in CI",
    closedBy: [["measure-core-and-promote-realtime", "Railway deploy to Core"]],
  },
  {
    name: "Core is tested on Bun, Node 22 and Node 24",
    closedBy: [
      ["measure-core-and-promote-realtime", "Postgres backend to Core"],
      ["measure-core-and-promote-realtime", "Realtime: CI and the move to Core"],
      ["promote-agent-adapters", "Tier 1 runtime tests"],
      ["meet-1-0-criteria", "Core features on every Tier 1 runtime"],
    ],
  },
  {
    name: "Reload p95 under 1 s for a 100-function app",
    closedBy: [
      ["meet-1-0-criteria", "The reference container"],
      ["meet-1-0-criteria", "Reload at 100 functions"],
    ],
  },
  {
    name: "`relkit check` memory within its limit",
    closedBy: [["meet-1-0-criteria", "Check memory"]],
  },
  {
    name: "The pages show where each criterion stands",
    closedBy: [
      ["measure-core-and-promote-realtime", "Metrics page"],
      ["meet-1-0-criteria", "Pages and criteria"],
    ],
  },
];

const count = (tasks: readonly ProgressTask[]): string =>
  `${tasks.filter((task) => task.done).length} of ${tasks.length}`;
const allTasks = (change: ChangeProgress): ProgressTask[] =>
  change.phases.flatMap((phase) => phase.tasks);
const short = (text: string, limit = 120): string =>
  text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`;
const cell = (text: string): string => text.replaceAll("|", "\\|");

function status(tasks: readonly ProgressTask[]): string {
  const done = tasks.filter((task) => task.done).length;
  if (tasks.length > 0 && done === tasks.length) return "done";
  return done === 0 ? "not started" : "in progress";
}

function currentPhase(change: ChangeProgress): ProgressPhase | undefined {
  return change.phases.find((phase) => phase.tasks.some((task) => !task.done));
}

function summaryRow(change: ChangeProgress): string {
  const tasks = allTasks(change);
  const phase = currentPhase(change);
  const next = phase?.tasks.find((task) => !task.done);
  const state = change.archivedOn ? `archived ${change.archivedOn}` : status(tasks);
  const where = phase ? `${phase.number}. ${phase.title}` : "";
  const task = next ? `${next.id} ${short(next.text, 70)}` : "";
  return `| [${change.name}](#${change.name}) | ${count(tasks)} | ${state} | ${cell(where)} | ${cell(task)} |`;
}

function waiting(changes: readonly ChangeProgress[]): string[] {
  return changes.flatMap((change) => [
    ...allTasks(change)
      .filter((task) => !task.done && task.text.startsWith("Owner:"))
      .map(
        (task) => `- **${change.name}**, task ${task.id}: ${short(task.text.slice(6).trim(), 200)}`,
      ),
    ...change.openQuestions.map((question) => `- **${change.name}**, open question: ${question}`),
  ]);
}

function criterionRow(criterion: Criterion, changes: readonly ChangeProgress[]): string {
  const parts = criterion.closedBy.map(([name, title]) => {
    const change = changes.find((entry) => entry.name === name);
    const phase = change?.phases.find((entry) => entry.title === title);
    if (!phase) return { label: `${name}: phase "${title}" not found`, tasks: [] };
    return { label: `${name} ${phase.number}`, tasks: phase.tasks };
  });
  const tasks = parts.flatMap((part) => part.tasks);
  const labels = parts.map((part) => part.label).join("; ");
  return `| ${criterion.name} | ${cell(labels)} | ${count(tasks)} | ${status(tasks)} |`;
}

function changeSection(change: ChangeProgress): string[] {
  const tasks = allTasks(change);
  const open = tasks.filter((task) => !task.done).slice(0, 3);
  const links = ["proposal", "design", "tasks"]
    .map((file) => `[${file}](${change.path}/${file}.md)`)
    .join(", ");
  return [
    `## ${change.name}`,
    "",
    `${change.title}`,
    "",
    `${count(tasks)} tasks done${change.archivedOn ? `, archived ${change.archivedOn}` : ""}. Files: ${links}.`,
    "",
    "| Phase | Done | Status |",
    "| --- | --- | --- |",
    ...change.phases.map(
      (phase) =>
        `| ${phase.number}. ${cell(phase.title)} | ${count(phase.tasks)} | ${status(phase.tasks)} |`,
    ),
    "",
    ...(open.length > 0
      ? ["Next open tasks:", "", ...open.map((task) => `- ${task.id} ${short(task.text)}`), ""]
      : []),
  ];
}

/**
 * Renders the whole progress file.
 * @param changes - Changes in the order they are listed.
 * @param criteria - Criteria and the phases that close them.
 * @returns Markdown ending with one newline.
 */
export function renderProgress(
  changes: readonly ChangeProgress[],
  criteria: readonly Criterion[],
): string {
  const every = changes.flatMap(allTasks);
  const blocked = waiting(changes);
  return [
    "# Progress",
    "",
    "<!-- Generated by scripts/openspec-progress.ts from the tasks.md, design.md and proposal.md of each change. Do not edit: check a task in its tasks.md and this file follows. -->",
    "",
    `${count(every)} tasks done across ${changes.length} changes. Refresh by hand with \`bun run progress\`.`,
    "",
    "## Changes",
    "",
    "| Change | Done | State | Current phase | Next task |",
    "| --- | --- | --- | --- | --- |",
    ...changes.map(summaryRow),
    "",
    "## Waiting on you",
    "",
    ...(blocked.length > 0 ? blocked : ["Nothing."]),
    "",
    "## 1.0 criteria",
    "",
    "| Criterion | Closed by (change and phase) | Done | Status |",
    "| --- | --- | --- | --- |",
    ...criteria.map((criterion) => criterionRow(criterion, changes)),
    "",
    ...changes.flatMap(changeSection),
  ]
    .join("\n")
    .replace(/\n+$/u, "\n");
}
