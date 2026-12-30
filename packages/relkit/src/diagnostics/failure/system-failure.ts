/** Names the environment's mistakes: what an error code of the operating system means to a user. */

import type { Failure } from "./failure.types.js";
import { createFailure, redactFailure } from "./failure.js";

/** The fields Node and Bun set on a failed system call. */
interface SystemError extends Error {
  readonly code: string;
  readonly syscall?: string;
  readonly path?: string;
  readonly address?: string;
  readonly hostname?: string;
  readonly port?: number | string;
}

interface SystemRule {
  readonly code: string;
  readonly message: (error: SystemError) => string;
}

const denied: SystemRule = {
  code: "RELKIT_FILE_ACCESS",
  message: ({ path }) => `Permission was denied for ${path ?? "a file"}.`,
};

const full: SystemRule = {
  code: "RELKIT_DISK_FULL",
  message: ({ path }) => `No space was left on the disk to write ${path ?? "a file"}.`,
};

const unreachable: SystemRule = {
  code: "RELKIT_CONNECTION_FAILED",
  message: (error) => `Could not connect to ${peer(error)}.`,
};

const missing: SystemRule = {
  code: "RELKIT_FILE_MISSING",
  message: ({ path, syscall }) =>
    syscall?.startsWith("spawn") === true
      ? `The program ${path ?? syscall.slice("spawn ".length)} was not found.`
      : `The file ${path ?? "a command needs"} does not exist.`,
};

const mismatched: SystemRule = {
  code: "RELKIT_FILE_KIND",
  message: ({ code, path }) =>
    code === "EISDIR"
      ? `${path ?? "A path"} is a folder, and a file was expected.`
      : `A part of ${path ?? "a path"} is a file, and a folder was expected.`,
};

const RULES: ReadonlyMap<string, SystemRule> = new Map([
  ["EACCES", denied],
  ["EPERM", denied],
  ["EROFS", denied],
  ["ENOSPC", full],
  ["EDQUOT", full],
  ["ENOENT", missing],
  ["ENOTDIR", mismatched],
  ["EISDIR", mismatched],
  [
    "ENOTEMPTY",
    {
      code: "RELKIT_FILE_ACCESS",
      message: ({ path }) =>
        `${path ?? "A folder"} still holds files, so it could not be removed or replaced.`,
    },
  ],
  ["EMFILE", { code: "RELKIT_FILES_LIMIT", message: () => "Too many files are open." }],
  ["ENFILE", { code: "RELKIT_FILES_LIMIT", message: () => "Too many files are open." }],
  ["EPIPE", unreachable],
  ["ECONNREFUSED", unreachable],
  ["ConnectionRefused", unreachable],
  ["FailedToOpenSocket", unreachable],
  ["ECONNRESET", unreachable],
  ["EHOSTUNREACH", unreachable],
  ["ENETUNREACH", unreachable],
  ["ENOTFOUND", unreachable],
  ["EAI_AGAIN", unreachable],
  ["ETIMEDOUT", unreachable],
  [
    "EADDRINUSE",
    {
      code: "RELKIT_PORT_IN_USE",
      message: ({ port }) =>
        `${port === undefined ? "The port" : `Port ${port}`} is already in use.`,
    },
  ],
]);

/** The names older versions of Bun give a failed `fetch`, which has no system call. */
const FETCH_CODES: ReadonlySet<string> = new Set(["ConnectionRefused", "FailedToOpenSocket"]);

/**
 * Reads a failed system call. Its native code, such as `ENOENT`, is the value that was found; it is
 * never published as the code of the failure.
 * @typeParam Thrown - The caught value, narrowed here.
 * @param thrown - The caught value.
 * @param secrets - Exact values to mask.
 * @returns The record, or undefined for any other value.
 * @example systemFailure(error) ?? causeOf(error, "RELKIT_INTERNAL_ERROR");
 */
export function systemFailure<Thrown>(
  thrown: Thrown,
  secrets: readonly string[] = [],
): Failure | undefined {
  const error = systemErrorOf(thrown);
  const rule = error === undefined ? undefined : RULES.get(error.code);
  if (error === undefined || rule === undefined) {
    return undefined;
  }

  return redactFailure(
    createFailure({ code: rule.code, message: rule.message(named(error)), found: error.code }),
    secrets,
  );
}

/** Errors of a database client that only wrap the one that says what happened. */
const WRAPPERS: ReadonlySet<unknown> = new Set([
  "SqlError",
  "ConnectionError",
  "PostgresBackendError",
]);

/** System calls that fail before a request leaves this machine. */
const NOT_SENT: ReadonlySet<string> = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  ...FETCH_CODES,
]);

/**
 * Tells whether a request failed before any server could receive it, so nothing it asked for was
 * done. After a lost connection or a timeout that is not known. Ask it of one request only: the last
 * error of a client that sends again by itself does not speak for the tries before it.
 * @typeParam Thrown - The caught value, narrowed here.
 * @param thrown - What the request threw.
 * @returns Whether no server was reached.
 * @example if (!wasNeverSent(error)) return unknownOutcome(request);
 */
export function wasNeverSent<Thrown>(thrown: Thrown): boolean {
  if (thrown instanceof AggregateError) {
    return thrown.errors.length > 0 && thrown.errors.every((error) => wasNeverSent(error));
  } else if (thrown instanceof Error && thrown.message === "fetch failed") {
    return wasNeverSent(thrown.cause);
  }

  const code = systemErrorOf(thrown)?.code;

  return code !== undefined && NOT_SENT.has(code);
}

/**
 * Finds the failed system call in what was thrown. A connection to a name with several addresses
 * fails as an aggregate of one error per address, and `fetch` wraps it once more under Node.
 * An error of the application that wraps another keeps its own words.
 */
function systemErrorOf<Thrown>(thrown: Thrown): SystemError | undefined {
  if (!(thrown instanceof Error)) {
    return undefined;
  } else if (isSystemError(thrown)) {
    return thrown;
  } else if (thrown instanceof AggregateError) {
    return thrown.errors.map((error) => systemErrorOf(error)).find((error) => error !== undefined);
  } else {
    const wraps =
      thrown.message === "fetch failed" || ("_tag" in thrown && WRAPPERS.has(thrown._tag));

    return wraps ? systemErrorOf(thrown.cause) : undefined;
  }
}

function isSystemError(error: Error): error is SystemError {
  return (
    "code" in error &&
    typeof error.code === "string" &&
    ("syscall" in error || FETCH_CODES.has(error.code))
  );
}

/** A temporary folder that was not made has a template for a name, so its parent is named. */
function named(error: SystemError): SystemError {
  return error.syscall === "mkdtemp" && error.path !== undefined
    ? { ...error, path: error.path.replace(/[\\/][^\\/]*$/u, "") }
    : error;
}

function peer({ address, hostname, path, port }: SystemError): string {
  // Bun's `fetch` gives the whole address as the path.
  const url = path !== undefined && URL.canParse(path) ? new URL(path).host : undefined;
  const host = address ?? hostname ?? url ?? "the server";

  return port === undefined ? host : `${host}:${port}`;
}
