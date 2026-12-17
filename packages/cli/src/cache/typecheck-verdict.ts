/**
 * Keeps the verdict of a type-check that passed (design D10): one file per check mode,
 * `.relkit/cache/typecheck/<mode>.json`, beside the compiler's own incremental state. A verdict
 * is read only under an equal digest and only after its diagnostics match their recorded hash;
 * a file that does not parse or verify is removed and read as none. The cache service reads and
 * writes it, atomically through its staged rename.
 */
import { Effect, Option, Schema } from "effect";
import type { Diagnostic } from "relkit/diagnostics";
import { CliCache } from "./cache.service.js";
import { sha256 } from "./cache-hash.js";
import { CACHE_FORMAT } from "./cache.schemas.js";
import { typecheckVerdictJson, verdictDiagnosticsJson } from "./typecheck-cache.schemas.js";
import type { TypecheckVerdict } from "./typecheck-cache.types.js";

/** Directory of the type-check's state and verdicts, relative to the cache directory. */
export const TYPECHECK_DIRECTORY = "typecheck";

/**
 * Names the verdict file of a mode.
 * @param mode - Check mode.
 * @returns Path relative to the cache directory.
 */
function verdictFile(mode: string): string {
  return `${TYPECHECK_DIRECTORY}/${mode}.json`;
}

/**
 * Reads the stored verdict of a mode when it was reached under a digest.
 * @param request - Project root, mode and the current digest.
 * @returns The stored diagnostics; none when absent, reached under another digest, or damaged.
 */
export const readVerdictEffect = Effect.fn("Cache.readVerdict")(function* (request: {
  readonly projectRoot: string;
  readonly mode: string;
  readonly digest: string;
}) {
  const cache = yield* CliCache;
  const record = { projectRoot: request.projectRoot, file: verdictFile(request.mode) };
  const maybeText = yield* cache
    .readRecord(record)
    .pipe(Effect.orElseSucceed(() => Option.none<string>()));
  if (Option.isNone(maybeText)) return Option.none<readonly Diagnostic[]>();
  const maybeVerdict = yield* verifiedVerdict(maybeText.value);
  // A damaged verdict never verifies, so it goes.
  if (Option.isNone(maybeVerdict))
    return yield* cache
      .removeRecord(record)
      .pipe(Effect.ignore, Effect.as(Option.none<readonly Diagnostic[]>()));
  const verdict = maybeVerdict.value;
  return verdict.digest === request.digest
    ? Option.some<readonly Diagnostic[]>(verdict.diagnostics)
    : Option.none<readonly Diagnostic[]>();
});

/**
 * Parses a verdict file and verifies its diagnostics against their recorded hash.
 * @param text - The file's text.
 * @returns The verdict, or none when it does not parse, is of another format, or fails its hash.
 */
const verifiedVerdict = Effect.fn("Cache.verifyVerdict")(function* (text: string) {
  const maybeStored = yield* Schema.decodeUnknownEffect(typecheckVerdictJson)(text).pipe(
    Effect.option,
  );
  if (Option.isNone(maybeStored)) return Option.none<TypecheckVerdict>();
  const stored = maybeStored.value;
  if (stored.format !== CACHE_FORMAT || sha256(stored.diagnostics) !== stored.hash)
    return Option.none<TypecheckVerdict>();
  return yield* Schema.decodeUnknownEffect(verdictDiagnosticsJson)(stored.diagnostics).pipe(
    Effect.map((diagnostics): TypecheckVerdict => ({ digest: stored.digest, diagnostics })),
    Effect.option,
  );
});

/**
 * Stores the verdict of a type-check that passed.
 * @param request - Project root, mode and the verdict.
 * @returns Completion; a failed write is logged and is not the check's failure.
 */
export const storeVerdictEffect = Effect.fn("Cache.storeVerdict")(function* (request: {
  readonly projectRoot: string;
  readonly mode: string;
  readonly verdict: TypecheckVerdict;
}) {
  const cache = yield* CliCache;
  const diagnostics = JSON.stringify(request.verdict.diagnostics);
  const text = `${JSON.stringify({
    format: CACHE_FORMAT,
    digest: request.verdict.digest,
    diagnostics,
    hash: sha256(diagnostics),
  })}\n`;
  yield* cache
    .writeRecord({ projectRoot: request.projectRoot, file: verdictFile(request.mode), text })
    .pipe(
      Effect.catchTag("CliAdapterError", (error) =>
        Effect.logDebug("The type-check verdict was not stored in the cache.", error.message),
      ),
    );
});
