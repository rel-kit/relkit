/**
 * `relkit check` keeps the code of a coded failure only when the diagnostics catalog has it; any
 * other `RELKIT_X: ` prefix stays in the message under `RELKIT_CHECK_FAILED`. An error with a record
 * keeps what the record says.
 */
import { expect, test } from "bun:test";
import { codedFailure } from "relkit/diagnostics/failure";
import { failureDiagnostic, loadFailure } from "../src/commands/check-failure-code.js";

test("a catalog code passes through with the text after its prefix", () => {
  const diagnostic = failureDiagnostic(
    "RELKIT_PROVIDER_CATEGORY: providers.email has a job adapter.",
  );
  expect(diagnostic.code).toBe("RELKIT_PROVIDER_CATEGORY");
  expect(diagnostic.message).toBe("providers.email has a job adapter.");
});

test("an unknown code keeps the whole message under RELKIT_CHECK_FAILED", () => {
  const diagnostic = failureDiagnostic("RELKIT_MADE_UP: something broke.");
  expect(diagnostic.code).toBe("RELKIT_CHECK_FAILED");
  expect(diagnostic.message).toContain("RELKIT_MADE_UP: something broke.");
});

test("a record gives the code, both values and its own fix", () => {
  const failure = codedFailure({
    code: "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION",
    message: "The export's contract has format 9; this relkit reads format 1.",
    found: "9",
    expected: "1",
    fix: { text: "Upgrade relkit.", command: "bun add relkit@latest" },
  });

  expect(
    loadFailure({ code: "RELKIT_EVALUATOR_IMPORT_FAILED", message: failure.message, failure }),
  ).toEqual({
    code: "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION",
    severity: "error",
    message: failure.message,
    found: "9",
    expected: "1",
    suggestion: "Upgrade relkit. Run `bun add relkit@latest`.",
  });
});

test("a module that failed without a RelKit code keeps the evaluator's", () => {
  expect(
    loadFailure({ code: "RELKIT_EVALUATOR_IMPORT_FAILED", message: "x is undefined" }),
  ).toEqual({
    code: "RELKIT_EVALUATOR_IMPORT_FAILED",
    severity: "error",
    message: "x is undefined",
  });
});
