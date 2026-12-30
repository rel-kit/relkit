/** Codes of log lines about work that no request or command waits for. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const backgroundCodes = [
  {
    code: "RELKIT_AGENT_SUPERVISION_FAILED",
    title: "Agent run lost part of its supervision",
    happened:
      "RelKit could not renew an agent run's claim, apply a control to it, or store how it ended. The log line says which.",
    fix: "Check that the agent state provider is reachable. A run whose claim was lost is stopped, and another worker can take it up again.",
  },
  {
    code: "RELKIT_JOB_SCHEDULE_SYNC_FAILED",
    title: "Job schedule was not registered",
    happened:
      "The jobs service refused a schedule of your app, did not confirm it, or already holds one with this ID that another app or environment made. The server is not ready until its schedules are registered, and it keeps trying.",
    fix: "Read the message for the schedule. Give it another ID when another app owns it, or change its cron or interval to one the jobs service supports.",
  },
  {
    code: "RELKIT_JOBS_WORKER_STEP_FAILED",
    title: "Jobs worker could not finish a step",
    happened:
      "The Postgres jobs worker could not claim a run, renew its lease or enqueue a schedule. The worker tries again at its next interval.",
    fix: "If the line repeats, check that the jobs database is running and that its migrations are applied. The line names the operation.",
  },
  {
    code: "RELKIT_REALTIME_PRESENCE_RELEASE_FAILED",
    title: "Presence was not released",
    happened:
      "A client left a channel, and RelKit could not tell the realtime provider. The client stays listed until its presence expires.",
    fix: "Nothing to do for one line. If it repeats, check that the realtime provider is reachable.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
