/** Every way the Inspector ends by itself has a code, a sentence and an exit status. */
import { expect, it } from "@effect/vitest";
import { Cause } from "effect";
import { InspectionConnectionError } from "relkit/inspector-api/connection";
import { inspectorFailure } from "../src/tool-failure.js";

function failed(operation: string, cause: Error) {
  return inspectorFailure(Cause.fail(new InspectionConnectionError({ operation, cause })));
}

it.each([
  ["launch.invalid", "RELKIT_INSPECTOR_USAGE", 2],
  ["ui.port-in-use", "RELKIT_PORT_IN_USE", 1],
  ["ui.port", "RELKIT_PORT_UNAVAILABLE", 1],
  ["ui.node-missing", "RELKIT_INSPECTOR_NODE_REQUIRED", 1],
  ["ui.not-ready", "RELKIT_INSPECTOR_UI_FAILED", 1],
  ["ui.exited", "RELKIT_INSPECTOR_UI_FAILED", 1],
  ["container.invalid-mounts", "RELKIT_INSPECTOR_CONTAINER", 1],
] as const)("%s prints %s", (operation, code, exitCode) => {
  const { failure, exitCode: status } = failed(operation, new Error("What happened."));

  expect(failure.code).toBe(code);
  expect(status).toBe(exitCode);
});

it("the words of an unknown error stay out, and its operation is named", () => {
  const { failure } = failed("bridge.request", new Error("Bearer private-token"));

  expect(failure).toMatchObject({
    code: "RELKIT_INSPECTOR_FAILED",
    message: "The Inspector stopped during bridge.request.",
  });
  expect(JSON.stringify(failure)).not.toContain("private-token");
});

it("a defect is a failure too", () => {
  expect(inspectorFailure(Cause.die(new Error("private"))).failure).toMatchObject({
    code: "RELKIT_INSPECTOR_FAILED",
  });
});
