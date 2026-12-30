/** Applies only authorized dependency installation before selected project verification. */

import { join } from "node:path";
import { Effect } from "effect";

import {
  AddScaffoldError,
  type ScaffoldPlan,
  type ScaffoldVerification,
} from "create-relkit/add-types";
import { domainError, publicFailure } from "create-relkit/generator-errors";
import { failWith, recordOf } from "../cli-failure.js";

import type { ApplyScaffoldContext } from "./add-transaction.types.js";

import { checkEffect, installEffect, packagesAvailableEffect } from "./add-transaction-process.js";
import {
  packageManagerCommands,
  projectPackageManager,
  type PackageManagerCommands,
} from "create-relkit/package-manager";
export const verifyScaffoldTransaction = Effect.fn("ScaffoldTransaction.verify")(function* (
  plan: ScaffoldPlan,
  context: ApplyScaffoldContext,
  packages: readonly string[],
  installRequired: boolean,
) {
  const manager = packageManagerCommands(projectPackageManager(plan.projectRoot));
  let verification: ScaffoldVerification;
  if (context.deferVerification)
    verification = {
      status: "skipped",
      reason: "Validation is deferred until project creation finishes.",
      command: manager.run("check"),
    };
  else if (installRequired && plan.request.install) {
    context.onProgress?.("Installing dependencies...");
    const command = installCommand(manager, context.bunExecutable);
    verification = yield* installEffect(
      context,
      command,
      plan.projectRoot,
      manager.installText,
    ).pipe(Effect.andThen(checkEffect(plan, context)), Effect.mapError(keptPackages));
  } else if (packages.length > 0 && !(yield* packagesAvailableEffect(plan.projectRoot, packages)))
    verification = {
      status: "skipped",
      reason: `New packages are not installed: ${packages.join(", ")}`,
      command: manager.run("check"),
    };
  else verification = yield* checkEffect(plan, context);
  return verification;
});

export function scaffoldTransactionResult(
  plan: ScaffoldPlan,
  context: ApplyScaffoldContext,
  packages: readonly string[],
  verification: ScaffoldVerification,
) {
  const { installText } = packageManagerCommands(projectPackageManager(plan.projectRoot));
  // A plan that brings tables may skip its check with every package in place.
  const installed = plan.request.install || packages.length === 0;
  const unverified = verification.status === "skipped" && !context.deferVerification;
  return Object.freeze({
    ok: true as const,
    command: "add" as const,
    kind: plan.request.kind,
    projectRoot: plan.projectRoot,
    createdFiles: Object.freeze(
      plan.operations.filter((item) => item.action === "create").map((item) => item.path),
    ),
    updatedFiles: Object.freeze(
      plan.operations.filter((item) => item.action === "update").map((item) => item.path),
    ),
    installedPackages: Object.freeze(plan.request.install ? packages : []),
    warnings: plan.warnings,
    ...(plan.notes === undefined ? {} : { notes: plan.notes }),
    verification,
    nextSteps: Object.freeze([
      ...(unverified && !installed ? [installText] : []),
      ...plan.nextSteps,
      ...(unverified ? [verification.command] : []),
    ]),
  });
}

/** The rollback restores the project's files; what the install put in `node_modules` stays. */
function keptPackages(error: unknown) {
  const thrown = publicFailure(error);
  if (thrown instanceof AddScaffoldError && thrown.failure === undefined) {
    return error;
  }

  const record = {
    ...recordOf(thrown),
    outcome: "Your files were restored. Installed packages may still be in `node_modules`.",
  };

  return domainError(
    thrown instanceof AddScaffoldError
      ? new AddScaffoldError(thrown.code, thrown.message, record)
      : failWith(record),
  );
}

/**
 * Spells the project's install with its package manager.
 * @param manager - The project's package manager.
 * @param bunExecutable - Explicit Bun executable, when given.
 * @returns Executable and arguments.
 */
function installCommand(
  manager: PackageManagerCommands,
  bunExecutable: string | undefined,
): string[] {
  if (manager.name !== "bun") return [manager.name, ...manager.install];
  const onBun = typeof globalThis.process.versions.bun === "string";
  return [bunExecutable ?? (onBun ? globalThis.process.execPath : "bun"), ...manager.install];
}
