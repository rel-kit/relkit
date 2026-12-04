/**
 * The line `relkit check` and startup print when a job service in `providers` takes the jobs that
 * name no connection beside a Postgres `database` entry: adding a job service moves those jobs and
 * their schedules off Postgres, and runs already stored there stay behind. It is not a warning and
 * fails nothing. Both read the compiled application graph.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";

/** Code of the note; documented in the diagnostics catalog. */
export const JOBS_SERVICE_SELECTED_CODE = "RELKIT_JOBS_SERVICE_SELECTED";

/** The graph fields this note reads. */
interface GraphNode {
  readonly kind?: string;
  readonly capability?: string;
  readonly profile?: string;
  readonly defaults?: { readonly job?: string };
  readonly adapter?: { readonly adapterId?: string };
}

/**
 * Names the entry that runs the jobs naming no connection, when it is a job service beside a
 * Postgres database entry.
 * @param graphText - Compiled application graph JSON.
 * @returns The line, or undefined when no job service takes such jobs from Postgres.
 */
export function jobRoutingNote(graphText: string): string | undefined {
  let nodes: readonly GraphNode[];
  try {
    nodes = (JSON.parse(graphText) as { readonly nodes?: readonly GraphNode[] }).nodes ?? [];
  } catch {
    return undefined;
  }
  const selected = nodes.find((node) => node.kind === "app")?.defaults?.job;
  const jobs = nodes.filter((node) => node.kind === "provider" && node.capability === "job");
  const service = jobs.find((node) => node.profile === selected);
  if (service === undefined || service.adapter?.adapterId === "postgres-job") return undefined;
  const databases = jobs.filter((node) => node.adapter?.adapterId === "postgres-job");
  if (databases.length === 0) return undefined;
  if (!nodes.some((node) => node.kind === "job" && node.profile === selected)) return undefined;
  const database = databases.find((node) => node.profile === "default") ?? databases[0]!;
  return `jobs without a connection run on providers.${selected}, not on database.${database.profile}`;
}

/**
 * Reports the line as an info diagnostic of `relkit check`.
 * @param graphText - Compiled application graph JSON.
 * @returns One info diagnostic, or none.
 */
export function jobRoutingDiagnostics(graphText: string): readonly Diagnostic[] {
  const note = jobRoutingNote(graphText);
  return note === undefined
    ? []
    : [
        createDiagnostic({
          code: JOBS_SERVICE_SELECTED_CODE,
          severity: "info",
          message: note,
          suggestion:
            'A job that must stay on the database names it with connection, such as connection: "default".',
        }),
      ];
}
