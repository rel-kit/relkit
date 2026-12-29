/** Checks the record of a database error whose cause is another one. */
import { expect, it } from "vitest";
import { DatabaseError } from "../../src/database/database-errors.js";

const failed = (cause?: Error) =>
  new DatabaseError({
    code: "RELKIT_DB_STATEMENT_FAILED",
    message: "The database refused a statement.",
    ...(cause === undefined ? {} : { cause }),
  });

it("ends where a cause leads back to the error", () => {
  const driver = new Error("driver");
  const error = failed(driver);
  driver.cause = error;

  expect(error.failure.causes).toHaveLength(1);
});

it("builds each record of a chain once", () => {
  let error = failed();
  for (let depth = 0; depth < 18; depth += 1) {
    error = failed(error);
  }
  const started = performance.now();

  expect(error.failure.causes).toHaveLength(1);
  expect(performance.now() - started).toBeLessThan(500);
});
