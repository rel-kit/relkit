/** What a test database says when its driver package does not load. */
import { expect, test } from "bun:test";
import { driverUnavailable } from "../../src/test-database-errors.js";

test("only a package that is not there is a missing one", () => {
  const missing = Object.assign(new Error("Cannot find package '@relkit/mysql' from '/app'"), {
    code: "ERR_MODULE_NOT_FOUND",
  });

  expect(driverUnavailable("@relkit/mysql", missing)).toMatchObject({
    code: "RELKIT_TEST_DATABASE_UNAVAILABLE",
    message: "@relkit/mysql is not installed.",
    failure: { fix: { text: "Add @relkit/mysql to the project's dependencies." } },
  });
});

test("a package that fails while it loads keeps its own error", () => {
  const error = driverUnavailable("@relkit/mysql", new SyntaxError("Unexpected token"));

  expect(error.message).toBe("@relkit/mysql could not be loaded.");
  expect(error.failure.causes?.[0]?.message).toContain("Unexpected token");
});
