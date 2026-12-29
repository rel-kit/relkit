/** Runs selected installation and local verification commands within the scaffold transaction, awaiting owned process and output settlement before rollback. */

import { join } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { resolveRelkitExecutableEffect } from "create-relkit/generate-process";

import {
  ADD_FAILURE_CODES,
  AddScaffoldError,
  type ScaffoldPlan,
  type ScaffoldVerification,
} from "create-relkit/add-types";

import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { GeneratorProcess } from "create-relkit/generator-process";
import type { GeneratorCommandResult } from "create-relkit/generator-process.types";
import { domainError } from "create-relkit/generator-errors";
import { packageManagerCommands, projectPackageManager } from "create-relkit/package-manager";

import type { ApplyScaffoldContext } from "./add-transaction.types.js";
import { checkFailure } from "./add-check-failure.js";

/** The next step of a plan that brings tables; the command runs after the files are written. */
export const CREATE_MIGRATION = "relkit db migrate create";

/** The next step of a plan that brings a Better Auth config; its entities come from the command. */
export const GENERATE_AUTH = "relkit auth generate";

/** The one diagnostic each next step answers: the command needs the files the plan just wrote. */
const PENDING_STEPS = [
  {
    step: CREATE_MIGRATION,
    code: "RELKIT_DB_MIGRATION_PENDING",
    reason: "The new tables have no migration yet.",
  },
  {
    step: GENERATE_AUTH,
    code: "RELKIT_AUTH_ENTITIES_STALE",
    reason: "The auth entities are not generated yet.",
  },
] as const;

/**
 * Checks the mutated project before transaction ownership is committed. A check that fails only for
 * what the plan's own next steps make keeps the files, as those steps need them.
 * @param plan - Complete immutable operation plan.
 * @param context - Caller-owned settings and cancellation.
 * @returns The verification status and its stable public check-command description.
 */
export const checkEffect = Effect.fn("ScaffoldTransaction.check")(
  function* (plan: ScaffoldPlan, context: ApplyScaffoldContext) {
    context.onProgress?.("Checking project...");
    const executable = yield* resolveRelkitExecutableEffect(context, plan.projectRoot);
    const command = packageManagerCommands(projectPackageManager(plan.projectRoot)).run("check");
    const args = [executable, "check", "--project-root", plan.projectRoot];
    const result = yield* outputEffect(context, args, plan.projectRoot);
    const reason = pendingReason(result, plan.nextSteps);
    if (reason !== undefined)
      return { status: "skipped", reason, command } satisfies ScaffoldVerification;
    yield* requireSuccess(result, args, (output) => checkFailure(output, plan));
    return { status: "passed", command } satisfies ScaffoldVerification;
  },
  (effect) => observeExecution("generator", "ScaffoldTransaction.check", effect),
);

/**
 * Runs one install or check command with the transaction's scoped process authority.
 * @param context - Caller-owned settings and cancellation.
 * @param command - Literal executable and argument vector.
 * @param code - Stable category code included in the resulting diagnostic.
 * @param cwd - Working directory for the operation.
 * @param label - Text that names the command in a failure message, such as `pnpm install failed: `.
 * @returns Completion after the command exits successfully; cancellation/nonzero exit retain public failure codes.
 */
export const runEffect = Effect.fn("ScaffoldTransaction.run")(
  function* (
    context: ApplyScaffoldContext,
    command: readonly string[],
    code: typeof ADD_FAILURE_CODES.installation | typeof ADD_FAILURE_CODES.validation,
    cwd: string,
    label = "",
  ) {
    yield* requireSuccess(
      yield* outputEffect(context, command, cwd),
      command,
      (output) => new AddScaffoldError(code, label + output),
    );
  },
  (effect) => observeExecution("generator", "ScaffoldTransaction.run", effect),
);

/** Runs a command and returns its exit status and output, unless the caller cancelled. */
const outputEffect = Effect.fn("ScaffoldTransaction.output")(function* (
  context: ApplyScaffoldContext,
  command: readonly string[],
  cwd: string,
) {
  const result = yield* (yield* GeneratorProcess).run(command, cwd);
  if (context.signal?.aborted) return yield* Effect.fail(domainError(cancelled()));
  return result;
});

/** Fails with the command's own output, as the caller's failure, when it did not succeed. */
function requireSuccess(
  result: GeneratorCommandResult,
  command: readonly string[],
  failure: (output: string) => AddScaffoldError,
) {
  if (result.exitCode === 0) return Effect.void;
  const output = result.stderr?.trim() || result.stdout?.trim() || `${command[0]} failed.`;
  return Effect.fail(domainError(failure(output)));
}

/** Says what is still to make when the next steps answer every error a failed check printed. */
function pendingReason(
  { exitCode, stderr, stdout }: GeneratorCommandResult,
  nextSteps: readonly string[],
): string | undefined {
  if (exitCode === 0) return undefined;
  const output = stderr?.trim() || stdout?.trim() || "";
  // The auth gate prints its bare code; every other finding of the check has a severity before it.
  const printed = output.matchAll(
    /^(?:(?:\S.* - )?error ([A-Z][A-Z0-9_]*)|(RELKIT_[A-Z0-9_]+)): /gmu,
  );
  const codes = new Set([...printed].map(([, finding, bare]) => finding ?? bare));
  const pending = PENDING_STEPS.filter(
    ({ step, code }) => nextSteps.includes(step) && codes.has(code),
  );

  if (codes.size === 0 || pending.length !== codes.size) return undefined;
  return pending.map(({ reason }) => reason).join(" ");
}

/**
 * Checks independent package paths with bounded traversal instead of unowned Promise batches.
 * @param root - Absolute project or owned resource root.
 * @param packages - Package names whose installed paths are required.
 * @returns Whether every requested package path is currently accessible.
 */
export const packagesAvailableEffect = Effect.fn("ScaffoldTransaction.packagesAvailable")(
  function* (root: string, packages: readonly string[]) {
    const fs = yield* GeneratorFileSystem;
    const results = yield* Effect.forEach(
      packages,
      (name) =>
        fs.access(join(root, "node_modules", ...name.split("/"))).pipe(
          Effect.as(true),
          Effect.catch(() => Effect.succeed(false)),
        ),
      { concurrency: 4 },
    );
    return results.every(Boolean);
  },
  (effect) => observeExecution("generator", "ScaffoldTransaction.packagesAvailable", effect),
);

/**
 * Constructs the unchanged public cancellation error.
 * @returns The canonical RELKIT_ADD_CANCELLED AddScaffoldError with exit code 130.
 */
export function cancelled(): AddScaffoldError {
  return new AddScaffoldError(ADD_FAILURE_CODES.cancellation, "Scaffolding was cancelled.");
}
