/**
 * Lets one local CI run use act at a time. act names a job's container after the workflow and the
 * job, so a second run removes the first run's containers and both fail.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** @param pid - Process ID. @returns Whether that process is running. */
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Takes the lock, replacing one whose process has ended.
 * @param path - Lock file. @returns A release function, or the ID of the run that holds the lock.
 */
export function lockCiLocal(path: string): (() => void) | number {
  mkdirSync(dirname(path), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(path, String(process.pid), { flag: "wx" });
      return () => rmSync(path, { force: true });
    } catch {
      const holder = Number(readFileSync(path, "utf8"));
      if (Number.isInteger(holder) && holder > 0 && running(holder)) return holder;
      rmSync(path, { force: true });
    }
  }
  throw new Error(`Cannot take ${path}`);
}
