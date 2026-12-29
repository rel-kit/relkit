/**
 * The end of an import command (design D15, D23 and D30, Labs): after the files are written, it
 * creates the import's first migration with the existing `relkit db migrate create` (never `up`),
 * reads the installed version's provenance, and prints the result lines: what was imported, the
 * files, what was not mounted with the flag that mounts it, what to fill in next and the
 * provenance warning. A failed migration keeps the written files and returns its exit status.
 * Under `--json` the migration's result is part of the one document printed.
 */
import { Effect, Option } from "effect";
import type { Failure } from "relkit/diagnostics/failure";
import { failureJson } from "relkit/diagnostics/failure-printer";
import { CLI_EXIT_CODES, type CliCommandContext } from "../main-support.js";
import { dbStepEffect, type DbStepResult } from "./import-db-step.js";
import type { InstalledContracts } from "./installed-contract.js";
import { warningLines, warningsField } from "./import-warnings.js";
import { provenanceWarningEffect } from "./provenance.js";

/**
 * The lines an import command collected while planning.
 * @experimental
 */
export interface ImportSummary {
  /** What was imported or brought up to date, one line each. */
  readonly lines: string[];
  /** What the developer fills in next. */
  readonly next: string[];
  /** Suggestions left out, each with the flag or command that mounts it. */
  readonly skipped: string[];
  /** What does not fit any more, as coded findings. */
  readonly warnings?: readonly Failure[];
}

/**
 * What the transaction wrote and what is left to run.
 * @experimental
 */
export interface ImportOutcome extends ImportSummary {
  /** Files created, project-relative. */
  readonly created: readonly string[];
  /** Files changed, project-relative. */
  readonly updated: readonly string[];
  /** The migration to create, when an import has entities. */
  readonly migrate?: { readonly name: string; readonly adoptTables: boolean };
}

/**
 * Creates the migration, reads the provenance and prints the result.
 * @param context - The invocation's presentation and cancellation.
 * @param root - The application root.
 * @param installed - The imported package.
 * @param outcome - What was written and what to run.
 * @returns Success, or the exit status of a failed migration step.
 * @experimental
 */
export const finishImportEffect = Effect.fn("Imports.finish")(function* (
  context: CliCommandContext,
  root: string,
  installed: InstalledContracts,
  outcome: ImportOutcome,
) {
  let status: number = CLI_EXIT_CODES.success;
  let step: DbStepResult["json"] = {};
  const next = [...outcome.next];
  if (outcome.migrate !== undefined) {
    const args = ["migrate", "create", "--name", outcome.migrate.name];
    if (outcome.migrate.adoptTables) args.push("--adopt-tables");
    ({ status, json: step } = yield* dbStepEffect(args, context, root));
    next.push(
      status === CLI_EXIT_CODES.success
        ? "Apply the migration with relkit db migrate up."
        : "The migration was not created. Fix the error, then run relkit db migrate create.",
    );
  }
  const provenance = yield* provenanceWarningEffect(root, installed.name, installed.version);
  const warnings = [...(outcome.warnings ?? []), ...Option.toArray(provenance)];
  const lines = [
    ...outcome.lines,
    ...outcome.created.map((file) => `  Created ${file}`),
    ...outcome.updated.map((file) => `  Updated ${file}`),
    ...outcome.skipped,
    ...next.map((line) => `Next: ${line}`),
    ...warningLines(context, warnings),
  ];
  context.reporter.output(
    {
      ok: status === CLI_EXIT_CODES.success,
      package: installed.name,
      version: installed.version,
      created: outcome.created,
      updated: outcome.updated,
      skipped: outcome.skipped,
      next,
      ...step,
      ...(Option.isSome(provenance) ? { warning: failureJson(provenance.value).message } : {}),
      ...warningsField(warnings),
    },
    lines.join("\n"),
  );

  return status;
});
