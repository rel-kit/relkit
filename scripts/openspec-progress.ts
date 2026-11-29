/**
 * Writes `openspec/PROGRESS.md` from the `tasks.md`, `design.md` and `proposal.md` of the open
 * OpenSpec changes, so the state of each change and each of its phases can be read in one place.
 * The file is derived only from those files: the same inputs always give the same text.
 *
 * Usage: bun scripts/openspec-progress.ts [--check | --hook]
 *   --check  exit 1 when the file on disk differs from what the changes say
 *   --hook   write quietly and always exit 0 (used by the Claude Code hook)
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CRITERIA, renderProgress, TRACKED_CHANGES } from "./openspec-progress/render.js";
import type { ChangeProgress, ProgressPhase } from "./openspec-progress/progress.types.js";

const TASK = /^- \[( |x)\] (\d+\.\d+) (.*)$/u;
const PHASE = /^## (\d+)\. (.+)$/u;
const QUESTION = /^\d+\. \*\*(.+?)\*\*/u;

/**
 * Reads the phases and tasks of a `tasks.md`.
 * @param markdown - Content of the file.
 * @returns Phases in file order, each with its tasks.
 */
export function parseTasks(markdown: string): ProgressPhase[] {
  const phases: ProgressPhase[] = [];
  for (const line of markdown.split("\n")) {
    const phase = PHASE.exec(line);
    if (phase) {
      phases.push({ number: Number(phase[1]), title: phase[2]!.trim(), tasks: [] });
      continue;
    }
    const task = TASK.exec(line);
    const current = phases.at(-1);
    if (task && current)
      current.tasks.push({ id: task[2]!, text: task[3]!.trim(), done: task[1] === "x" });
  }
  return phases;
}

/**
 * Reads the titles of the items under "Open questions" in a `design.md`.
 * @param markdown - Content of the file.
 * @returns One title per open question, without its trailing period.
 */
export function parseOpenQuestions(markdown: string): string[] {
  const start = markdown.indexOf("\n## Open questions");
  if (start === -1) return [];
  const rest = markdown
    .slice(start + 1)
    .split("\n")
    .slice(1);
  const end = rest.findIndex((line) => line.startsWith("## "));
  return (end === -1 ? rest : rest.slice(0, end)).flatMap((line) => {
    const match = QUESTION.exec(line);
    return match ? [match[1]!.replace(/[.:]$/u, "")] : [];
  });
}

function read(path: string): string {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

function readChange(directory: string, name: string, archivedOn?: string): ChangeProgress {
  const title = /^# (.+)$/mu.exec(read(join(directory, "proposal.md")))?.[1] ?? name;
  return {
    name,
    path: directory,
    title,
    phases: parseTasks(read(join(directory, "tasks.md"))),
    openQuestions: archivedOn ? [] : parseOpenQuestions(read(join(directory, "design.md"))),
    ...(archivedOn ? { archivedOn } : {}),
  };
}

/**
 * Collects every open change, and each tracked change that has been archived.
 * @param root - Repository root.
 * @returns Tracked changes first, in their fixed order, then the other open changes by name.
 */
export function readChanges(root: string): ChangeProgress[] {
  const changes = join(root, "openspec", "changes");
  const relative = (name: string): string => `changes/${name}`;
  const open = readdirSync(changes, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "archive")
    .filter((entry) => existsSync(join(changes, entry.name, "tasks.md")))
    .map((entry) => entry.name)
    .sort();
  const archive = join(changes, "archive");
  const archived = existsSync(archive) ? readdirSync(archive).sort() : [];
  const tracked = TRACKED_CHANGES.flatMap((name): ChangeProgress[] => {
    if (open.includes(name))
      return [{ ...readChange(join(changes, name), name), path: relative(name) }];
    const folder = archived.findLast((entry) => entry.slice(11) === name);
    if (folder === undefined) return [];
    const change = readChange(join(archive, folder), name, folder.slice(0, 10));
    return [{ ...change, path: relative(`archive/${folder}`) }];
  });
  const others = open
    .filter((name) => !TRACKED_CHANGES.includes(name))
    .map((name) => ({ ...readChange(join(changes, name), name), path: relative(name) }));
  return [...tracked, ...others];
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "..");
  const target = join(root, "openspec", "PROGRESS.md");
  const hook = process.argv.includes("--hook");
  try {
    const next = renderProgress(readChanges(root), CRITERIA);
    const current = read(target);
    if (process.argv.includes("--check")) {
      if (current !== next) {
        console.error("openspec/PROGRESS.md is out of date. Run: bun run progress");
        process.exit(1);
      }
    } else if (current !== next) {
      writeFileSync(target, next);
      if (!hook) console.log("Wrote openspec/PROGRESS.md");
    } else if (!hook) console.log("openspec/PROGRESS.md is up to date");
  } catch (error) {
    if (!hook) throw error;
  }
}
