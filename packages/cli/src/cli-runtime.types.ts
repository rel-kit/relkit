import type { CleanupIssue } from "./services/cleanup.types.js";

/** Receives what a command could not release, once its runtime is gone. */
export type CliCleanupReport = (evidence: readonly CleanupIssue[]) => void;
