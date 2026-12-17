/**
 * The stamps that let the starter of `relkit check` guess, before it loads the CLI, whether the
 * project is unchanged since its last successful check (design D14). They are the size and
 * modification time of every file and directory under the project root outside `node_modules`,
 * `.git` and `.relkit`, of the CLI's entry, and the check's arguments, kept in
 * `.relkit/cache/check-stamps.json` after a check that exited successfully.
 *
 * The guess never decides a result. When the stamps match, the starter loads the CLI in its own
 * process, which looks the check up by content as every check does, and hands the check back to
 * the staged processes when the lookup misses. When they differ, the check runs in stages as
 * before, so a changed project keeps the small starter beside the evaluator and the compiler. A
 * wrong guess costs memory or a process, never a stale result. Only `node:` modules are imported:
 * the starter stays small.
 */
import { lstatSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { timingsOptionFormat } from "./timings/timings-process.js";

/** The stamps file, relative to the project root. */
export const CHECK_STAMPS_FILE = ".relkit/cache/check-stamps.json";

/** Directories left out at the project root; `node_modules` is left out at any depth. */
const ROOT_SKIPPED = new Set([".git", ".relkit"]);

/** More entries than this and no stamps are kept: the check always runs in stages. */
const MAX_ENTRIES = 20_000;

/** What the stamps of one check cover. */
export interface StampedCheck {
  /** Absolute project root. */
  readonly projectRoot: string;
  /** The check's arguments. */
  readonly args: readonly string[];
  /** Absolute path of the CLI entry the starter runs. */
  readonly entry: string;
}

/**
 * Lists the stamps of a project as they are now.
 * @param check - Project root, arguments and CLI entry.
 * @returns One JSON text, or undefined when the tree cannot be read or is too large.
 */
export function currentCheckStamps({ projectRoot, args, entry }: StampedCheck): string | undefined {
  try {
    const entries: string[] = [stamp(entry, entry)];
    walk(projectRoot, "", entries);
    if (entries.length > MAX_ENTRIES) return undefined;
    return JSON.stringify({ version: 1, args: stampedArguments(args), entries });
  } catch {
    return undefined;
  }
}

/**
 * Tells whether the stamps of the last successful check still hold.
 * @param projectRoot - Absolute project root.
 * @param current - The stamps as they are now.
 * @returns True when the stored stamps equal them.
 */
export function checkStampsHold(projectRoot: string, current: string | undefined): boolean {
  if (current === undefined) return false;
  try {
    return readFileSync(join(projectRoot, CHECK_STAMPS_FILE), "utf8") === current;
  } catch {
    return false;
  }
}

/**
 * Keeps the stamps after a successful check, or removes them after any other outcome, so the
 * next check of a project that failed runs in stages.
 * @param projectRoot - Absolute project root.
 * @param stamps - The stamps to keep, or undefined to remove them.
 */
export function keepCheckStamps(projectRoot: string, stamps: string | undefined): void {
  const file = join(projectRoot, CHECK_STAMPS_FILE);
  try {
    if (stamps === undefined) rmSync(file, { force: true });
    // Only a check that stored its result reaches here, so the cache directory exists.
    else writeFileSync(file, stamps);
  } catch {
    // Stamps are a guess: without them the next check runs in stages.
  }
}

/**
 * The arguments that select what a check reads; `--timings` only changes what it prints.
 * @param args - The check's arguments.
 * @returns The arguments without the timings option.
 */
function stampedArguments(args: readonly string[]): readonly string[] {
  return args.filter((argument) => timingsOptionFormat(argument) === undefined);
}

/**
 * Adds the stamps of one directory and everything below it, in name order.
 * @param root - Absolute project root.
 * @param path - Directory relative to the root, empty for the root.
 * @param entries - Stamps collected so far.
 */
function walk(root: string, path: string, entries: string[]): void {
  // Names in one directory are unique, so they never compare equal.
  const listed = readdirSync(join(root, path), { withFileTypes: true }).sort((left, right) =>
    left.name < right.name ? -1 : 1,
  );
  for (const entry of listed) {
    if (entry.name === "node_modules" || (path === "" && ROOT_SKIPPED.has(entry.name))) continue;
    const relative = path === "" ? entry.name : `${path}/${entry.name}`;
    entries.push(stamp(join(root, relative), relative));
    if (entries.length > MAX_ENTRIES) return;
    // A linked directory is stamped as a link and not followed.
    if (entry.isDirectory()) walk(root, relative, entries);
  }
}

/**
 * Stamps one path without following a link.
 * @param absolute - Absolute path.
 * @param name - Name written in the stamp.
 * @returns `name size mtime`, the time in whole milliseconds.
 */
function stamp(absolute: string, name: string): string {
  const stats = lstatSync(absolute);
  return `${name} ${stats.size} ${Math.trunc(stats.mtimeMs)}`;
}
