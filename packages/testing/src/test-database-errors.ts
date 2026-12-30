/** The failure of a test database that needs a server: MySQL and MongoDB. */

import { causeOf, CodedError } from "relkit/diagnostics/failure";

const CODE = "RELKIT_TEST_DATABASE_UNAVAILABLE";

/** The error behind an unavailable database, and advice other than starting its server. */
export interface TestDatabaseUnavailableOptions extends ErrorOptions {
  readonly fix?: string;
}

/** Fails when no test database server can be reached, naming the variable and the two commands. */
export class TestDatabaseUnavailableError extends CodedError<typeof CODE> {
  /**
   * Creates the failure.
   * @param reason - What is missing.
   * @param variable - The variable that names the server: `MYSQL_URL` or `MONGO_URL`.
   * @param server - The server it names.
   * @param options - The error behind it, and other advice.
   */
  constructor(
    reason: string,
    variable = "MYSQL_URL",
    server = "a MySQL server",
    options: TestDatabaseUnavailableOptions = {},
  ) {
    const {
      cause,
      fix = `Set ${variable} to ${server}, or start the development one with \`relkit docker\` and \`docker compose up -d --wait\`.`,
    } = options;
    super(
      {
        code: CODE,
        message: `${reason}.`,
        fix: { text: fix },
        ...(cause === undefined ? {} : { causes: [causeOf(cause, CODE)] }),
      },
      cause === undefined ? {} : { cause },
    );
    this.name = "TestDatabaseUnavailableError";
  }
}

/**
 * The failure of a driver package that does not load.
 * @param name - The package.
 * @param cause - Why its import failed; only a package that is not there is a missing one.
 * @returns The error, with the advice for its cause.
 */
export function driverUnavailable(name: string, cause: unknown): TestDatabaseUnavailableError {
  const { code, message } = Object(cause) as {
    readonly code?: unknown;
    readonly message?: unknown;
  };
  const missing = code === "ERR_MODULE_NOT_FOUND" && String(message).includes(name);

  return new TestDatabaseUnavailableError(
    missing ? `${name} is not installed` : `${name} could not be loaded`,
    undefined,
    undefined,
    {
      cause,
      fix: missing ? `Add ${name} to the project's dependencies.` : `Fix the error in ${name}.`,
    },
  );
}
