/**
 * The type-check of a check through the cache (design D10). Before the compiler runs, the
 * type-check digest is computed from the check's key and the files the compiler could read, the
 * generated directory as it is on disk; with `reuse`, a verdict stored under an equal digest replaces the compiler run.
 * After a run whose check found no error, the digest is computed again and the verdict is stored
 * only when nothing changed while the compiler ran. Without a cache policy or a key there is no
 * digest, and the compiler runs as it always did, without incremental state.
 */
import { resolve } from "node:path";
import { Effect, Option } from "effect";
import type { Diagnostic } from "relkit/diagnostics";
import { applyCheckLevels } from "../compiler/check-levels.js";
import { CliCache } from "../cache/cache.service.js";
import { typecheckDigestEffect } from "../cache/typecheck-digest.js";
import type { TypecheckDigestRecord, TypecheckKey } from "../cache/typecheck-cache.types.js";
import {
  readVerdictEffect,
  storeVerdictEffect,
  TYPECHECK_DIRECTORY,
} from "../cache/typecheck-verdict.js";
import { templateTypeDiagnostics } from "./check-template-checks.js";
import type { CheckOptions, PreparedCheck } from "./check.types.js";

/** What the cache knows about a check's type-check before the compiler runs. */
export interface TypecheckLookup {
  /** The digest the type-check runs under; none when the cache cannot cover it. */
  readonly record: Option.Option<TypecheckDigestRecord>;
  /** The diagnostics of a verdict stored under an equal digest. */
  readonly stored: Option.Option<readonly Diagnostic[]>;
}

/**
 * Names the compiler's incremental state file of a check, or none when the check uses no cache.
 * @param options - The check's options.
 * @returns The check mode, which names the state file, or undefined.
 */
export function typecheckState(options: CheckOptions): string | undefined {
  return (options.cache ?? "off") === "off" ? undefined : (options.mode ?? "development");
}

/**
 * Computes the type-check digest and reads a verdict stored under it. With `refresh`
 * (`--no-cache`) no verdict is read and the compiler's state is removed first, so the compiler
 * starts cold and writes it again.
 * @param prepared - The check before its type-check.
 * @param options - Its cache policy, mode and key.
 * @returns The digest record and, with `reuse`, a stored verdict's diagnostics.
 */
export const typecheckLookupEffect = Effect.fn("Project.typecheckLookup")(function* (
  prepared: PreparedCheck,
  options: CheckOptions,
) {
  const none: TypecheckLookup = { record: Option.none(), stored: Option.none() };
  const state = typecheckState(options);
  const key = options.typecheckKey;
  if (state === undefined || key === undefined) return none;
  const { projectRoot } = prepared;
  if (options.cache === "refresh") {
    const cache = yield* CliCache;
    const file = `${TYPECHECK_DIRECTORY}/${state}.tsbuildinfo`;
    yield* cache.removeRecord({ projectRoot, file }).pipe(Effect.ignore);
  }
  const record = yield* digestRecord(prepared, state, { ...key, ...buildOf(options) });
  if (Option.isNone(record) || options.cache !== "reuse") return { ...none, record };
  const stored = yield* readVerdictEffect({
    projectRoot,
    mode: state,
    digest: record.value.digest,
  });
  return { record, stored } satisfies TypecheckLookup;
});

/**
 * Stores the verdict of a type-check whose check found no error, when the digest still holds.
 * @param check - The check that was type-checked.
 * @param typeDiagnostics - The type-check's diagnostics.
 * @param request - The check mode and the digest record from before the compiler ran.
 * @returns Completion; nothing is stored for a failed check or a file changed meanwhile.
 */
export const rememberVerdictEffect = Effect.fn("Project.rememberVerdict")(function* (
  check: PreparedCheck,
  typeDiagnostics: readonly Diagnostic[],
  request: { readonly mode: string; readonly record: Option.Option<TypecheckDigestRecord> },
) {
  if (Option.isNone(request.record)) return;
  const before = request.record.value;
  const levelled = applyCheckLevels(
    [...templateTypeDiagnostics(typeDiagnostics, check.projectRoot), ...check.diagnostics],
    check.config.check,
  );
  if (levelled.some(({ severity }) => severity === "error")) return;
  const after = yield* digestRecord(check, request.mode, before);
  // A published artifact that changed makes the next run type-check against it, then store.
  if (!Option.isSome(after) || after.value.digest !== before.digest) return;
  yield* storeVerdictEffect({
    projectRoot: check.projectRoot,
    mode: request.mode,
    verdict: { digest: before.digest, diagnostics: typeDiagnostics },
  });
});

/**
 * The build output a check's digest leaves out.
 * @param options - The check's options.
 * @returns The output directory, when the check is a build's.
 */
function buildOf(options: CheckOptions): { readonly buildDirectory?: string } {
  return options.buildDirectory === undefined ? {} : { buildDirectory: options.buildDirectory };
}

/**
 * Computes the digest record of a check's current files.
 * @param check - The check, for its root and generated directory.
 * @param mode - Check mode.
 * @param key - The check's key and, for a build, its output directory.
 * @returns The record; none when the cache cannot cover the type-check or the files cannot be read.
 */
function digestRecord(
  check: PreparedCheck,
  mode: string,
  key: TypecheckKey & { readonly buildDirectory?: string },
) {
  const { identity, sources } = key;
  const generatedDirectory = resolve(check.projectRoot, check.config.generatedDirectory);
  const build = key.buildDirectory === undefined ? {} : { buildDirectory: key.buildDirectory };
  const located = { identity, sources, generatedDirectory, ...build };
  return typecheckDigestEffect({ projectRoot: check.projectRoot, mode, ...located }).pipe(
    Effect.map(Option.map((digest): TypecheckDigestRecord => ({ ...located, digest }))),
    Effect.orElseSucceed(() => Option.none<TypecheckDigestRecord>()),
  );
}
