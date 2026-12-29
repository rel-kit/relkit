/** What the result of a failed worker masks: the application's words, and not RelKit's own. */
import { expect, test } from "bun:test";
import { authFailure } from "../../src/auth/auth-failure.js";
import { failWith } from "../../src/cli-failure.js";
import { notStarted } from "../../src/database/migrate-failure.js";
import { connectionSecrets, workerError } from "../../src/database/worker-failure.js";

const secrets = connectionSecrets("postgres://postgres:postgres@db.example/app");

test("a password that is also a package name does not garble the advice", () => {
  const error = failWith({
    code: "RELKIT_DB_DEPENDENCY",
    message: "@relkit/postgres is declared in package.json and not installed.",
    fix: { text: "Install it:", command: "bun add @relkit/postgres" },
  });
  const { failure } = workerError(error, secrets);

  expect(failure.message).toBe(error.message);
  expect(failure.fix?.command).toBe("bun add @relkit/postgres");
});

test.each([
  ["db migrate", (thrown: Error) => notStarted("up", thrown)],
  ["auth", (thrown: Error) => authFailure(thrown)],
  ["auth after a write", (thrown: Error) => authFailure(thrown, ["src/auth.ts"])],
])("%s masks the password in what the driver said", (_name, build) => {
  const driver = new Error("login with hunter2-long was refused");
  const result = workerError(build(driver), ["hunter2-long"]);

  expect(JSON.stringify(result)).not.toContain("hunter2-long");
  expect(JSON.stringify(result)).toContain("login with *** was refused");
});
