/** Diagnostic codes of the stored development records. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const observabilityCodes = [
  {
    code: "RELKIT_OBSERVABILITY_STATE_INCOMPATIBLE",
    title: "Development records have another format",
    happened:
      "The records of requests, logs and traces that `relkit dev` keeps on this computer were written by another RelKit version, in a format this one does not read.",
    fix: "Stop `relkit dev`, delete `.relkit/observability` in your project, and start it again. Only development records are deleted.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
