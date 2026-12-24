/** Shared parsed project options preserve absent overrides and finite dev preparation. */
import type { MinimumLogLevel } from "relkit/runtime-effect";
import type { RuntimeAdapterName } from "relkit/runtime";

/** Parsed shared project flags; absent overrides preserve authored configuration. */
export interface ProjectArgs {
  readonly projectRoot?: string;
  readonly port?: number;
  readonly inspectorPort?: number;
  readonly logLevel?: MinimumLogLevel;
  readonly verbose?: boolean;
  readonly noColor?: boolean;
  readonly prepare?: boolean;
  /** `relkit dev --send-emails`: send through the configured email entry, not the local outbox. */
  readonly sendEmails?: boolean;
  /** `relkit dev --send-push`: send through the push entries, not to the local outbox. */
  readonly sendPush?: boolean;
  /** Whether `relkit check --json` carries each generated file's text. */
  readonly includeOutputs?: boolean;
  /** `--timings` on dev, check or build: the invocation prints its stage timings. */
  readonly timings?: boolean;
  /** `--no-cache` on dev, check or build: the run reads nothing from `.relkit/cache`. */
  readonly noCache?: boolean;
  /** Runtime `relkit build` emits the production server for. */
  readonly runtime?: RuntimeAdapterName;
}
