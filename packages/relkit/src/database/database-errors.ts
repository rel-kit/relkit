/**
 * The coded failure of the database module. Repository methods reject with it before any statement
 * runs when a key or filter breaks a rule, when the database refuses a statement, such as a write
 * that breaks a unique key, and the invocation session rejects with it when a commit fails. Every
 * database failure that reaches application code is this error. Its `code` is one of the `RELKIT_DB_*` codes documented in `diagnostics/codes/database.ts`.
 */
import { Data } from "effect";
import { causeOf, codedFailure, type Failure } from "../diagnostics/failure/index.js";

/** The codes a {@link DatabaseError} carries. */
export type DatabaseErrorCode =
  | "RELKIT_SERVICE_IMPORT_WRITE_DENIED"
  | "RELKIT_DB_UPSERT_KEY"
  | "RELKIT_DB_VECTOR_VERSION"
  | "RELKIT_DB_VECTOR_FIELD"
  | "RELKIT_DB_WRITE_KEY"
  | "RELKIT_DB_FILTER_UNDEFINED"
  | "RELKIT_DB_NOT_FOUND"
  | "RELKIT_DB_PAGE"
  | "RELKIT_DB_COMMIT_FAILED"
  | "RELKIT_DB_TRANSACTION_ABORTED"
  | "RELKIT_DB_TRANSACTIONS_REQUIRED"
  | "RELKIT_DB_QUERY_DIALECT"
  | "RELKIT_DB_FILTER_PARAMS"
  | "RELKIT_DB_READ_ONLY"
  | "RELKIT_DB_HOOK_FAILED"
  | "RELKIT_DB_CAUSAL_SECRET"
  | "RELKIT_DB_VIEW_DIALECT"
  | "RELKIT_DB_AUDIT_NAME"
  | "RELKIT_DB_WHERE_OPERATOR"
  | "RELKIT_DB_UNIQUE_VIOLATION"
  | "RELKIT_DB_FOREIGN_KEY_VIOLATION"
  | "RELKIT_DB_NOT_NULL_VIOLATION"
  | "RELKIT_DB_CHECK_VIOLATION"
  | "RELKIT_DB_LOCK_CONFLICT"
  | "RELKIT_DB_CONNECTION_FAILED"
  | "RELKIT_DB_STATEMENT_FAILED";

/** Errors whose record is being built, so a cause that leads back to one of them ends there. */
const reading = new WeakSet<DatabaseError>();

/** A database rule was broken, the database refused a statement, or a commit failed. */
export class DatabaseError extends Data.TaggedError("DatabaseError")<{
  /** The stable `RELKIT_DB_*` code. */
  readonly code: DatabaseErrorCode;
  /** A sentence that names the entity and the fields, never their values. */
  readonly message: string;
  /** The entity the call ran on, when there is one. */
  readonly entity?: string;
  /**
   * What caused it: the hook's own error, or the database driver's failure as a plain `Error` with
   * the driver's message and, when the driver gives one, its `code`.
   */
  readonly cause?: Error;
  /** What to do, when the message alone does not say it. */
  readonly fix?: string;
}> {
  /** The record the printer reads; it holds the driver's own message as its cause. */
  get failure(): Failure {
    const { code, message, cause, fix } = this;
    const input = { code, message, ...(fix === undefined ? {} : { fix: { text: fix } }) };
    if (cause === undefined || reading.has(this)) {
      return codedFailure(input);
    }

    reading.add(this);
    try {
      return codedFailure({ ...input, causes: [causeOf(cause, code)] });
    } finally {
      reading.delete(this);
    }
  }
}

/**
 * Builds a {@link DatabaseError}.
 * @param code - The code.
 * @param message - What happened, naming the entity and fields.
 * @param entity - The entity name.
 * @returns The error, ready to throw.
 */
export function databaseError(
  code: DatabaseErrorCode,
  message: string,
  entity?: string,
): DatabaseError {
  return new DatabaseError({
    code,
    message,
    ...(entity === undefined ? {} : { entity }),
  });
}
