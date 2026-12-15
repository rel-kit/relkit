/** The type-check a `deferred` check hands to its caller (design D11). */
import type { Effect, Option } from "effect";
import type { CliAdapterError } from "../cli-errors.js";
import type { CliCompiler } from "../services/compiler.service.js";
import type { CliFileSystem } from "../services/filesystem.service.js";
import type { CliCache } from "../cache/cache.service.js";
import type { TypecheckDigestRecord } from "../cache/typecheck-cache.types.js";
import type { CheckResult } from "./check-result.types.js";

/** The outcome of a deferred type-check. */
export interface DeferredTypecheckResult {
  /** The check published again, with the type-check's diagnostics. */
  readonly result: CheckResult;
  /** The digest the type-check ran under, or none when the cache could not cover it. */
  readonly record: Option.Option<TypecheckDigestRecord>;
}

/** Runs a deferred type-check: from the cache's verdict, or with the project's compiler. */
export type DeferredTypecheck = Effect.Effect<
  DeferredTypecheckResult,
  CliAdapterError,
  CliCompiler | CliFileSystem | CliCache
>;
