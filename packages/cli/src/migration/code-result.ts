/**
 * Projects code-migration plans and receipts into the result `relkit migrate` prints, and
 * renders its human summary: changed files with the rules that changed them, then the findings
 * that describe those edits, then those left to change by hand, each as `file:line  message`,
 * then the next commands. File bytes never appear.
 */
import { packageManagerCommands, projectPackageManager } from "create-relkit/package-manager";
import type { CodeMigrationPlan, CodeMigrationResult } from "./code-migration.types.js";
import type { CodeReceiptRecord } from "./code-receipt.schemas.js";

/**
 * Spells the commands to run after a migration with the project's package manager.
 * @param root - Project root.
 * @returns Install, check, typecheck and test commands.
 */
function nextSteps(root: string): readonly string[] {
  const manager = packageManagerCommands(projectPackageManager(root));
  return [manager.installText, manager.run("check"), manager.run("typecheck"), manager.run("test")];
}

/**
 * Builds the result of a preview or write.
 * @param plan - Planned changes and findings.
 * @param status - Outcome.
 * @param receipt - Receipt path after a write.
 * @returns The printable result.
 */
export function codeMigrationResult(
  plan: CodeMigrationPlan,
  status: CodeMigrationResult["status"],
  receipt?: string,
): CodeMigrationResult {
  return {
    ok: status !== "refused",
    status,
    changes: plan.changes.map((change) => ({
      path: change.path,
      created: change.before === undefined,
      ...(change.removed === true ? { removed: true } : {}),
      rules: change.rules,
    })),
    findings: plan.findings,
    ...(receipt === undefined ? {} : { receipt }),
    nextSteps: status === "committed" ? nextSteps(plan.root) : [],
  };
}

/**
 * Builds the result of a rollback.
 * @param root - Project root.
 * @param receipt - Restored record.
 * @param path - Record path.
 * @returns The printable result.
 */
export function codeRollbackResult(
  root: string,
  receipt: CodeReceiptRecord,
  path: string,
): CodeMigrationResult {
  return {
    ok: true,
    status: "rolled-back",
    changes: receipt.edits.map((edit) => ({
      path: edit.path,
      created: edit.before === undefined,
      ...(edit.after === undefined ? { restored: true } : {}),
      rules: [],
    })),
    findings: [],
    receipt: path,
    nextSteps: nextSteps(root),
  };
}

/** The verb printed before a changed path. */
function changeVerb(change: CodeMigrationResult["changes"][number]): string {
  if (change.restored === true) return "restore";
  if (change.created) return "create";
  if (change.removed === true) return "remove";
  return "update";
}

/**
 * Renders the human summary.
 * @param result - Printable result.
 * @returns Plain text lines for the terminal.
 */
export function renderCodeMigration(result: CodeMigrationResult): string {
  const title = {
    preview: "Preview: relkit migrate would change these files. Run with --write to apply.",
    noop: "Nothing to migrate.",
    committed: "Migrated. Undo with relkit migrate --rollback <record>.",
    "rolled-back": "Rolled back the migration.",
    refused: "Migration refused.",
  }[result.status];
  const lines = [title];
  for (const change of result.changes) {
    const rules = change.rules.length > 0 ? `  (${change.rules.join(", ")})` : "";
    lines.push(`  ${changeVerb(change)} ${change.path}${rules}`);
  }
  const done = result.findings.filter((finding) => finding.applied === true);
  const manual = result.findings.filter(
    (finding) => finding.applied !== true && finding.code === undefined,
  );
  const heading = result.status === "committed" ? "Changed" : "Planned changes";
  for (const [title, findings] of [
    [heading, done],
    ["Change these by hand", manual],
  ] as const) {
    if (findings.length === 0) continue;
    lines.push("", `${title} (${findings.length}):`);
    for (const finding of findings)
      lines.push(`  ${finding.file}:${finding.line}  ${finding.message}`);
  }
  if (result.receipt !== undefined) lines.push("", `Migration record: ${result.receipt}`);
  if (result.nextSteps.length > 0)
    lines.push("", "Next:", ...result.nextSteps.map((step) => `  ${step}`));
  return lines.join("\n");
}
