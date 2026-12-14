/**
 * `relkit check` keeps the code of a coded failure only when the diagnostics catalog has it; any
 * other `RELKIT_X: ` prefix stays in the message under `RELKIT_CHECK_FAILED`.
 */
import { expect, test } from "bun:test";
import { failureDiagnostic } from "../src/commands/check-failure-code.js";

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
