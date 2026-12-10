/**
 * Turns a failure of the ORM or the database driver into a {@link DatabaseError}, so application
 * code meets RelKit's error and a `RELKIT_DB_*` code whatever runs beneath. A failure is told by the
 * class names of its prototype chain, not by `instanceof`: a server build may bundle a second copy
 * of the ORM, and this module must not load the ORM. The driver's message can hold a value of a
 * row, so it stays on `cause` and never enters the error's own message.
 */
import { DatabaseError, type DatabaseErrorCode } from "./database-errors.js";

/** The ORM's failure classes, most specific first, and the code of each. */
const DRIVER_FAILURES: readonly (readonly [string, DatabaseErrorCode, string])[] = [
  ["UniqueConstraintViolationException", "RELKIT_DB_UNIQUE_VIOLATION", "breaks a unique key"],
  [
    "ForeignKeyConstraintViolationException",
    "RELKIT_DB_FOREIGN_KEY_VIOLATION",
    "breaks a foreign key: a row it refers to is missing, or a row still refers to it",
  ],
  [
    "NotNullConstraintViolationException",
    "RELKIT_DB_NOT_NULL_VIOLATION",
    "leaves a required column without a value",
  ],
  ["CheckConstraintViolationException", "RELKIT_DB_CHECK_VIOLATION", "breaks a check constraint"],
  ["DeadlockException", "RELKIT_DB_LOCK_CONFLICT", "met a deadlock"],
  ["LockWaitTimeoutException", "RELKIT_DB_LOCK_CONFLICT", "waited too long for a lock"],
  ["ConnectionException", "RELKIT_DB_CONNECTION_FAILED", "could not reach the database"],
  ["DriverException", "RELKIT_DB_STATEMENT_FAILED", "failed in the database"],
];

/** The connection failure, by the codes below. */
const UNREACHABLE = ["RELKIT_DB_CONNECTION_FAILED", "could not reach the database"] as const;

/**
 * Driver codes the ORM leaves as a plain `DriverException`, and their code: Postgres's
 * `lock_not_available` (a statement waited past `lock_timeout`, or `NOWAIT` found a lock), the
 * socket errors of Node and Bun when the server does not answer, and Postgres's connection
 * failures (class `08`) and server shutdowns.
 */
const DRIVER_CODES: Readonly<Record<string, readonly [DatabaseErrorCode, string]>> = {
  "55P03": ["RELKIT_DB_LOCK_CONFLICT", "waited too long for a lock"],
  ...Object.fromEntries(
    [
      "ECONNREFUSED",
      "ECONNRESET",
      "ENOTFOUND",
      "ETIMEDOUT",
      "EHOSTUNREACH",
      "ENETUNREACH",
      "EPIPE",
      "PROTOCOL_CONNECTION_LOST",
      "08000",
      "08001",
      "08003",
      "08004",
      "08006",
      "57P01",
      "57P02",
      "57P03",
    ].map((code) => [code, UNREACHABLE]),
  ),
};

/** The ORM's own failures, such as a query it refuses to build. */
const ORM_FAILURES: readonly string[] = ["ValidationError"];

function classNames(error: object): readonly string[] {
  const names: string[] = [];
  for (
    let proto: object | null = Object.getPrototypeOf(error);
    proto !== null && proto !== Object.prototype;
    proto = Object.getPrototypeOf(proto)
  )
    names.push((proto.constructor as { name?: string } | undefined)?.name ?? "");
  return names;
}

/**
 * The driver's failure as a plain `Error`: its message, its stack and the driver's code.
 * @param failure - The ORM's or the driver's failure.
 * @returns An error of no ORM class.
 */
export function driverCause(failure: unknown): Error {
  if (!(failure instanceof Error)) return new Error(String(failure));
  if (failure instanceof DatabaseError) return failure;
  const names = classNames(failure);
  if (!names.includes("DriverException") && !ORM_FAILURES.some((name) => names.includes(name)))
    return failure;
  const cause = new Error(failure.message);
  cause.name = "DatabaseDriverError";
  if (failure.stack !== undefined) cause.stack = failure.stack;
  const code = (failure as { code?: unknown }).code;
  if (typeof code === "string" || typeof code === "number")
    Object.defineProperty(cause, "code", { value: code, enumerable: true });
  return cause;
}

/**
 * The RelKit error of a failed database call, or the failure itself when it is not the ORM's.
 * @param failure - What the call threw.
 * @param subject - What ran, such as `User insert` or `database.query`.
 * @param options - The entity, and `driverOnly` where application code runs inside the call.
 * @returns A `DatabaseError` for an ORM or driver failure; any other value unchanged.
 */
export function codedFailure(
  failure: unknown,
  subject: string,
  options: { readonly entity?: string; readonly driverOnly?: boolean } = {},
): unknown {
  if (!(failure instanceof Error) || failure instanceof DatabaseError) return failure;
  const names = classNames(failure);
  const driverCode = String((failure as { code?: unknown }).code);
  const coded =
    names.includes("DriverException") && Object.hasOwn(DRIVER_CODES, driverCode)
      ? DRIVER_CODES[driverCode]
      : undefined;
  const driver =
    DRIVER_FAILURES.find(
      ([name, code]) => names.includes(name) && code !== "RELKIT_DB_STATEMENT_FAILED",
    ) ??
    (coded === undefined ? undefined : (["", ...coded] as const)) ??
    DRIVER_FAILURES.find(([name]) => names.includes(name));
  const known =
    driver ??
    (options.driverOnly !== true && ORM_FAILURES.some((name) => names.includes(name))
      ? (["", "RELKIT_DB_STATEMENT_FAILED", "could not run"] as const)
      : undefined);
  if (known === undefined) return failure;
  const [, code, what] = known;
  return new DatabaseError({
    code,
    message: `${code}: ${subject} ${what}; the cause holds the driver's message`,
    ...(options.entity === undefined ? {} : { entity: options.entity }),
    cause: driverCause(failure),
  });
}

/**
 * Runs a database call and rejects with RelKit's error when the ORM or the driver fails.
 * @typeParam Value - The call's result.
 * @param subject - What runs, for the message.
 * @param run - The call.
 * @param options - The entity, and `driverOnly` where application code runs inside the call.
 * @returns The call's result.
 */
export async function withCodedFailure<Value>(
  subject: string,
  run: () => Promise<Value>,
  options?: { readonly entity?: string; readonly driverOnly?: boolean },
): Promise<Value> {
  try {
    return await run();
  } catch (failure) {
    throw codedFailure(failure, subject, options);
  }
}
