/** Secondary resource-release evidence, separated from the authoritative public failure. */
export interface GeneratorCleanupFailure {
  readonly operation: "temporary-file" | "rollback" | "marker" | "stage" | "process";
  readonly cause: unknown;
  /** The project files and folders that a failed rollback left changed. */
  readonly files?: readonly string[];
}

/** Where cleanup evidence is kept, and what stayed changed. */
export interface CleanupFailureOptions {
  /** The public owner of an interruption; the exit owns the evidence otherwise. */
  readonly owner?: unknown;
  readonly files?: readonly string[];
}
