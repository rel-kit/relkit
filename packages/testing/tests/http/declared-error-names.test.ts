/** A declared error response matches a raised error by stored ID, or by the name a list gives. */
import { expect, test } from "vitest";
import { declaredErrorsOf, declaresError } from "../../src/application-error-names.ts";

test("a listed name declares the error whose stored ID it names", () => {
  const response = { kind: "error", errorId: "orders.notFound" };
  expect(declaresError(response, "orders.notFound")).toBe(true);
  expect(declaresError(response, "orders.not-found")).toBe(true);
  expect(declaresError(response, "orders.gone")).toBe(false);
  expect(declaresError({ kind: "success", errorId: "orders.notFound" }, "orders.notFound")).toBe(
    false,
  );
});

test("a function's names follow its error descriptors", () => {
  const notFound = { id: "orders.notFound" };
  expect(
    declaredErrorsOf({ errors: [notFound], declaredErrors: [notFound, "orders.gone"] }),
  ).toEqual([notFound, "orders.gone"]);
});
