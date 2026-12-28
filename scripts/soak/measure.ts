/** Reads what a running server holds: the memory and the open files of it and its child processes. */
import { readdir } from "node:fs/promises";

/** One reading of a process and the processes it started. */
export interface Reading {
  /** False once the process is gone. */
  readonly alive: boolean;
  readonly rssMb: number;
  /** Null where the platform has no `/proc`. */
  readonly fds: number | null;
}

/**
 * Measures a process and its descendants.
 * @param pid - The process.
 * @returns Their resident memory and open files together.
 */
export async function measure(pid: number): Promise<Reading> {
  const listed = Bun.spawn(["ps", "-A", "-o", "pid=,ppid=,rss="], { stdout: "pipe" });
  const rows = (await new Response(listed.stdout).text())
    .split("\n")
    .map((line) => line.trim().split(/\s+/).map(Number))
    .filter((row) => row.length === 3 && row.every(Number.isFinite)) as [number, number, number][];
  await listed.exited;

  const family = new Set([pid]);
  // A child is listed after or before its parent, so the list is read until no one joins.
  for (let joined = true; joined;) {
    joined = false;
    for (const [child, parent] of rows)
      if (family.has(parent) && !family.has(child)) {
        family.add(child);
        joined = true;
      }
  }
  const members = rows.filter(([member]) => family.has(member));
  const alive = members.some(([member]) => member === pid);
  const kilobytes = members.reduce((sum, [, , rss]) => sum + rss, 0);

  const counts = await Promise.all(
    members.map(([member]) =>
      readdir(`/proc/${member}/fd`).then(
        (entries) => entries.length,
        () => null,
      ),
    ),
  );
  const fds = counts.every((count) => count === null)
    ? null
    : counts.reduce<number>((sum, count) => sum + (count ?? 0), 0);
  return { alive, rssMb: Number((kilobytes / 1024).toFixed(1)), fds };
}
