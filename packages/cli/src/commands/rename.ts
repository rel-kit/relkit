/**
 * Runs `relkit rename <kind> <from> <to>` (design D15): it previews every edit by default and, with
 * `--write`, applies them under a migration record, so a failing edit restores every file. A rename
 * that moves a stored ID data is keyed by needs `--accept-identity-change`.
 */
import { resolve } from "node:path";
import { Effect, Exit } from "effect";
import { cliValidation } from "../cli-errors.js";
import { CLI_EXIT_CODES, fail, type CliCommandContext } from "../main-support.js";
import { LayoutFiles } from "../migration/layout-files.service.js";
import { migrationFile } from "../migration/layout-paths.js";
import { createCodeReceipt } from "../migration/code-receipt.js";
import { publishCodeEdits, restoreCodeEdits } from "../migration/code-publication.js";
import { assertTouchedFilesClean } from "../migration/code-operations.js";
import type { CodeReceiptEditRecord } from "../migration/code-receipt.schemas.js";
import { planRename } from "../rename/rename-plan.js";
import { KIND_SUFFIX } from "../rename/rename-target.js";
import type { RenameKind, RenamePlan } from "../rename/rename.types.js";
import { reportMigrationFailure } from "./migrate-failure.js";

const source = /\.[cm]?[jt]sx?$/;
const skipped = /(?:^|\/)(?:node_modules|\.relkit|dist)\//;

/**
 * Runs the rename command.
 * @param args - `<kind> <from> <to>` and its flags.
 * @param context - Command context.
 * @returns The exit code.
 */
export const runRenameEffect = Effect.fn("Cli.rename")(
  function* (args: readonly string[], context: CliCommandContext) {
    const options = yield* cliValidation(() => renameArguments(args));
    const files = yield* LayoutFiles;
    const inventory = (yield* files.inventory(options.root)).filter(
      (file) => source.test(file.path) && !skipped.test(file.path),
    );
    const sources = new Map(
      inventory.map((file) => [file.path, Buffer.from(file.bytes, "base64").toString("utf8")]),
    );
    const plan = planRename(sources, options);
    if ("code" in plan) return yield* Effect.fail(fail(plan.code, plan.message));
    const preview = renderPlan(plan, options);
    if (!options.write) {
      context.reporter.output({ ok: true, status: "preview", ...summary(plan) }, preview);
      return CLI_EXIT_CODES.success;
    }
    if (plan.keyedBy !== undefined && !options.acceptIdentityChange)
      return yield* Effect.fail(
        fail(
          "RELKIT_RENAME_IDENTITY",
          `${plan.keyedBy}, so renaming ${options.from} changes what they route to. Nothing changed; run again with --accept-identity-change to rename it.`,
        ),
      );
    const snapshots = new Map(inventory.map((file) => [file.path, file]));
    const edits: CodeReceiptEditRecord[] = [...plan.files].map(([path, text]) => {
      const before = snapshots.get(path);
      const after =
        text === undefined
          ? undefined
          : migrationFile(path, Buffer.from(text), before?.mode ?? 0o644);
      return {
        path,
        ...(before === undefined ? {} : { before }),
        ...(after === undefined ? {} : { after }),
      };
    });
    yield* assertTouchedFilesClean(
      options.root,
      edits.map((edit) => edit.path),
    );
    const receipt = yield* Effect.acquireUseRelease(
      createCodeReceipt(options.root, edits),
      ({ path, receipt }) => publishCodeEdits(path, receipt).pipe(Effect.as(path)),
      ({ path, receipt }, exit) =>
        Exit.isFailure(exit)
          ? restoreCodeEdits(path, receipt, true).pipe(Effect.asVoid, Effect.orDie)
          : Effect.void,
    );
    context.reporter.output(
      {
        ok: true,
        status: "committed",
        receipt,
        ...summary(plan),
        ...(plan.keyedBy === undefined
          ? {}
          : { identityChange: `${plan.keyedBy}; they no longer route to ${options.to}.` }),
      },
      `${preview}\nRenamed. Migration record: ${receipt}`,
    );
    return CLI_EXIT_CODES.success;
  },
  (effect, _args, context) =>
    effect.pipe(Effect.catchCause((cause) => reportMigrationFailure(cause, context))),
);

/** The JSON fields every result shares. */
const summary = (plan: RenamePlan) => ({
  ...(plan.move === undefined ? {} : { move: plan.move }),
  edits: plan.lines,
  ...(plan.keyedBy === undefined ? {} : { keyedBy: plan.keyedBy }),
});

/** The human preview: the move, then each edit with file and line. */
function renderPlan(plan: RenamePlan, options: ReturnType<typeof renameArguments>): string {
  const lines = [`Rename ${options.kind} ${options.from} to ${options.to}`];
  if (plan.move !== undefined) lines.push(`  move ${plan.move.from} to ${plan.move.to}`);
  for (const line of plan.lines) lines.push(`  ${line.file}:${line.line}  ${line.text}`);
  if (plan.keyedBy !== undefined)
    lines.push(
      options.acceptIdentityChange
        ? `${plan.keyedBy}; they no longer route to ${options.to}.`
        : `${plan.keyedBy}. Applying it needs --accept-identity-change.`,
    );
  return lines.join("\n");
}

/** Parses the positional arguments and flags. */
function renameArguments(args: readonly string[]) {
  const positional: string[] = [];
  let root = ".";
  let write = false;
  let acceptIdentityChange = false;
  for (let index = 0; index < args.length; index++) {
    const value = args[index] ?? "";
    if (value === "--write") write = true;
    else if (value === "--accept-identity-change") acceptIdentityChange = true;
    else if (value === "--project-root") {
      const next = args[++index];
      if (next === undefined)
        throw fail("RELKIT_RENAME_USAGE", "Missing value for --project-root.", 2);
      root = next;
    } else if (value.startsWith("-"))
      throw fail("RELKIT_RENAME_USAGE", `Unknown option ${value}.`, 2);
    else positional.push(value);
  }
  const [kind, from, to] = positional;
  if (kind === undefined || from === undefined || to === undefined || positional.length > 3)
    throw fail("RELKIT_RENAME_USAGE", "Use relkit rename <kind> <from> <to>.", 2);
  if (!Object.hasOwn(KIND_SUFFIX, kind))
    throw fail(
      "RELKIT_RENAME_USAGE",
      `${kind} is not a kind relkit rename renames. Use one of: ${Object.keys(KIND_SUFFIX).join(", ")}.`,
      2,
    );
  return { kind: kind as RenameKind, from, to, root: resolve(root), write, acceptIdentityChange };
}
