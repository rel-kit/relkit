/** An installed engine package that fails to load fails server start with its own error, not as missing. */
import { expect, test, vi } from "vitest";

vi.mock("react-dom/server", () => {
  throw new TypeError("Expected CommonJS module to have a function wrapper");
});

test("ensureEmailEngine rethrows a load failure instead of reporting the package missing", async () => {
  const { ensureEmailEngine, EmailEngineMissingError } =
    await import("../../src/emails/runtime.ts");
  const error = await ensureEmailEngine().catch((caught: unknown) => caught);
  expect(error).not.toBeInstanceOf(EmailEngineMissingError);
  const text = `${String((error as Error).message)} ${String((error as Error).cause)}`;
  expect(text).toContain("function wrapper");
});
