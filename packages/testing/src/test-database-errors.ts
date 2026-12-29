/** The failure of a test database that needs a server: MySQL and MongoDB. */

import { CodedError } from "relkit/diagnostics/failure";

/** Fails when no test database server can be reached, naming the variable and the two commands. */
export class TestDatabaseUnavailableError extends CodedError<"RELKIT_TEST_DATABASE_UNAVAILABLE"> {
  /**
   * Creates the failure.
   * @param reason - What is missing.
   * @param variable - The variable that names the server: `MYSQL_URL` or `MONGO_URL`.
   * @param server - The server it names.
   */
  constructor(reason: string, variable = "MYSQL_URL", server = "a MySQL server") {
    super({
      code: "RELKIT_TEST_DATABASE_UNAVAILABLE",
      message: `${reason}.`,
      fix: {
        text: `Set ${variable} to ${server}, or start the development one with \`relkit docker\` and \`docker compose up -d --wait\`.`,
      },
    });
    this.name = "TestDatabaseUnavailableError";
  }
}
