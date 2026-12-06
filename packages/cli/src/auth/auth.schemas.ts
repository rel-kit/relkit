/**
 * The result of `relkit auth generate`, `relkit add auth <plugin>`, `relkit remove auth <plugin>`
 * and the stale check, which the auth worker writes and the CLI decodes. It names files, entities
 * and fields; it never carries a connection value or a statement.
 */
import { Schema } from "effect";

/** What the worker was asked to do. */
export const AuthAction = Schema.Literals(["generate", "add", "remove", "check"]);
export type AuthAction = typeof AuthAction.Type;

/** One entity the run added, changed or removed. */
export const AuthEntityChange = Schema.Struct({
  name: Schema.String,
  table: Schema.String,
  change: Schema.Literals(["added", "changed", "removed"]),
  /** The fields added (`+name`) or removed (`-name`) on a changed entity, or every field of a new one. */
  fields: Schema.Array(Schema.String),
});
export type AuthEntityChange = typeof AuthEntityChange.Type;

/** A run that did what it was asked. */
export const AuthSuccess = Schema.Struct({
  ok: Schema.Literal(true),
  command: Schema.Literals(["auth generate", "add auth", "remove auth", "auth check"]),
  /** The Better Auth config file, relative to the application root. */
  config: Schema.String,
  /** The generated entities file, relative to the application root. */
  entities: Schema.String,
  /** The plugin added or removed. */
  plugin: Schema.optionalKey(Schema.String),
  /** Whether the config file was edited. */
  configChanged: Schema.Boolean,
  /** Whether the database service was edited to register `authEntities`. */
  registered: Schema.Boolean,
  changes: Schema.Array(AuthEntityChange),
  /** The migration written, relative to the application root; absent when nothing changed. */
  migration: Schema.optionalKey(Schema.String),
  /** `remove auth`: the migration drops tables or columns and must be applied by hand. */
  destructive: Schema.optionalKey(Schema.Boolean),
});
export type AuthSuccess = typeof AuthSuccess.Type;

/** The codes a run can fail with. */
export const AuthCode = Schema.Literals([
  "RELKIT_AUTH_CONFIG",
  "RELKIT_AUTH_FIELD_UNSUPPORTED",
  "RELKIT_AUTH_ENTITIES_STALE",
  "RELKIT_DB_CONFIG",
  "RELKIT_DB_DEPENDENCY",
  "RELKIT_DB_HISTORY",
  "RELKIT_DB_MIGRATE_FAILED",
]);

/** A failed run: 2 for usage and configuration, 1 for an operational failure. */
export const AuthError = Schema.Struct({
  ok: Schema.Literal(false),
  code: AuthCode,
  message: Schema.String,
  exitCode: Schema.Literals([1, 2]),
});
export const AuthResponse = Schema.Union([AuthSuccess, AuthError]);
export type AuthResponse = typeof AuthResponse.Type;

/** An expected failure with a tool-authored, secret-free message. */
export class AuthCommandFailure extends Schema.TaggedError<AuthCommandFailure>()(
  "AuthCommandFailure",
  { code: AuthCode, message: Schema.String, exitCode: AuthError.fields.exitCode },
) {}
