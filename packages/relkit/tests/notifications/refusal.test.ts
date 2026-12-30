/** Checks that a refused send reaches its caller with the code, the message and the fix it had. */
import { expect, it } from "vitest";
import { failureOf } from "../../src/diagnostics/failure/index.js";
import {
  NotificationTooLongError,
  refusalOf,
  refusedError,
} from "../../src/notifications/runtime-errors.js";

it("carries the record across the service function", () => {
  const error = new NotificationTooLongError("orders.shipped", "to");
  const received = refusedError(JSON.parse(JSON.stringify(refusalOf(error))));

  expect(received).toMatchObject({ name: error.name, code: error.code, message: error.message });
  expect(failureOf(received)).toEqual(error.failure);
});
