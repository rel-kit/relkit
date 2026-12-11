/**
 * Compares every `uses: ./.github/workflows/...` call with the workflow it calls. GitHub refuses to
 * start a run (`startup_failure`) when a job of a called workflow asks for a permission the calling
 * job does not grant; act does not check this, so a local CI run cannot catch it.
 */
type Level = "none" | "read" | "write";
type Permissions = string | Record<string, Level> | undefined;
interface Job {
  readonly uses?: string;
  readonly permissions?: Permissions;
}
export interface Workflow {
  readonly permissions?: Permissions;
  readonly jobs: Record<string, Job>;
}

const RANK: Record<Level, number> = { none: 0, read: 1, write: 2 };

/**
 * Reads a permissions value as a scope-to-level map; `undefined` means unrestricted.
 * @param value - A `permissions:` value.
 * @returns The levels it grants or asks for, or `undefined` when it sets none.
 */
function levels(value: Permissions): Record<string, Level> | "all-read" | "all-write" | undefined {
  if (value === undefined) return undefined;
  if (value === "read-all") return "all-read";
  if (value === "write-all") return "all-write";
  if (typeof value === "string") throw new Error(`Unknown permissions value ${value}`);
  return value;
}

/**
 * Lists what each called job asks for beyond what its caller grants.
 * @param workflows - Workflow files by repository path.
 * @returns One line per scope a called job asks for and its caller does not grant.
 */
export function permissionViolations(workflows: Record<string, Workflow>): string[] {
  const violations: string[] = [];
  for (const [callerPath, caller] of Object.entries(workflows))
    for (const [callerJob, job] of Object.entries(caller.jobs ?? {})) {
      const target = job.uses?.match(/^\.\/(\.github\/workflows\/[^@]+)$/u)?.[1];
      if (target === undefined) continue;
      const called = workflows[target];
      if (called === undefined) {
        violations.push(`${callerPath} ${callerJob} calls missing ${target}`);
        continue;
      }
      // A calling job without its own permissions passes on the caller workflow's.
      const granted = levels(job.permissions ?? caller.permissions);
      if (granted === undefined || granted === "all-write") continue;
      for (const [name, calledJob] of Object.entries(called.jobs ?? {})) {
        const asked = levels(calledJob.permissions ?? called.permissions);
        if (asked === undefined) continue;
        if (asked === "all-read" || asked === "all-write") {
          violations.push(
            `${target} ${name} asks for ${asked}, more than ${callerPath} ${callerJob} grants`,
          );
          continue;
        }
        for (const [scope, level] of Object.entries(asked)) {
          const grant: Level =
            granted === "all-read"
              ? scope === "id-token"
                ? "none"
                : "read"
              : (granted[scope] ?? "none");
          if (RANK[level] > RANK[grant])
            violations.push(
              `${target} ${name} asks for ${scope}: ${level}; ${callerPath} ${callerJob} grants ${scope}: ${grant}`,
            );
        }
      }
    }
  return violations;
}
