/**
 * The format of a stored type-check verdict, `.relkit/cache/typecheck/<mode>.json`, and of the
 * build record, `.relkit/cache/build.json` (design D10, D11). Each is parsed before use and holds
 * the SHA-256 of the text it trusts, so a damaged file is a miss, never a wrong skip.
 */
import { Schema } from "effect";
import { diagnosticSchema } from "../commands/dev-check.schemas.js";

/** A verdict as written: the digest, the diagnostics as JSON text, and that text's hash. */
export const typecheckVerdictJson = Schema.fromJsonString(
  Schema.Struct({
    format: Schema.Number,
    /** The type-check digest the verdict was reached under. */
    digest: Schema.String,
    /** The type-check's diagnostics, JSON text. */
    diagnostics: Schema.String,
    /** SHA-256 of `diagnostics`. */
    hash: Schema.String,
  }),
);

/** The type-check's diagnostics inside a verdict. */
export const verdictDiagnosticsJson = Schema.fromJsonString(Schema.Array(diagnosticSchema));
