/** Runs selected installation and local verification commands within the scaffold transaction, awaiting owned process and output settlement before rollback. */

import { join } from "node:path";
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { createFailure } from "relkit/diagnostics/failure";
import { resolveRelkitExecutableEffect } from "create-relkit/generate-process";

import {
  ADD_FAILURE_CODES,
  AddScaffoldError,
  type ScaffoldPlan,
  type ScaffoldVerification,
} from "create-relkit/add-types";

import { GeneratorFileSystem } from "create-relkit/generator-filesystem";
import { GeneratorProcess } from "create-relkit/generator-process";
import { domainError } from "create-relkit/generator-errors";
import { nestedResult, printedText, type NestedFinding } from "create-relkit/nested-result";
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
    const args = [executable, "check", "--json", "--project-root", plan.projectRoot];
    const result = yield* outputEffect(context, args, plan.projectRoot);
    if (result.exitCode === 0) {
      return { status: "passed", command } satisfies ScaffoldVerification;
    }

    const check = nestedResult(result);
    const reason = pendingReason(check.findings, plan.nextSteps);

    return reason === undefined
      ? yield* Effect.fail(domainError(checkFailure(check, plan, result.exitCode)))
      : ({ status: "skipped", reason, command } satisfies ScaffoldVerification);
  },
  (effect) => observeExecution("generator", "ScaffoldTransaction.check", effect),
);

/**
 * Installs the project's packages with the transaction's scoped process authority.
 * @param context - Caller-owned settings and cancellation.
 * @param command - Literal executable and argument vector.
 * @param cwd - Working directory for the operation.
 * @param name - The command as the user would type it, such as `pnpm install`.
 * @returns Completion after the command succeeds; a failure carries what the command printed.
 */
export const installEffect = Effect.fn("ScaffoldTransaction.install")(
  function* (context: ApplyScaffoldContext, command: readonly string[], cwd: string, name: string) {
    const result = yield* outputEffect(context, command, cwd);
    if (result.exitCode === 0) {
      return;
    }

    const code = ADD_FAILURE_CODES.installation;
    const message = `\`${name}\` failed with exit code ${result.exitCode}.`;
    const text = printedText(result);
    const failure = createFailure({
      code,
      message,
      ...(text === "" ? {} : { output: { source: name, text } }),
    });

    return yield* Effect.fail(domainError(new AddScaffoldError(code, message, failure)));
  },
  (effect) => observeExecution("generator", "ScaffoldTransaction.install", effect),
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

/** Says what is still to make when the next steps answer every error the check found. */
function pendingReason(
  findings: readonly NestedFinding[],
  nextSteps: readonly string[],
): string | undefined {
  const codes = new Set(findings.map(({ failure }) => failure.code));
  const pending = PENDING_STEPS.filter(
    ({ step, code }) => nextSteps.includes(step) && codes.has(code),
  );

  return codes.size === 0 || pending.length !== codes.size
    ? undefined
    : pending.map(({ reason }) => reason).join(" ");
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
