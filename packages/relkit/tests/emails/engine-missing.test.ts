/** Server start fails with RELKIT_EMAIL_ENGINE_MISSING, naming each package that does not load. */
import { expect, test, vi } from "vitest";
import { failureOf } from "../../src/diagnostics/failure/index.ts";

vi.mock("react-email", () => {
  throw new Error("Cannot find package 'react-email'");
});

test("ensureEmailEngine names the missing package and its install command", async () => {
  const { ensureEmailEngine, EmailEngineMissingError } =
    await import("../../src/emails/runtime.ts");
  const error = await ensureEmailEngine().catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(EmailEngineMissingError);
  expect(error).toMatchObject({
    code: "RELKIT_EMAIL_ENGINE_MISSING",
    packages: ["react-email"],
    message: expect.stringContaining("react-email is not installed"),
  });
  expect(failureOf(error as Error)?.fix?.text).toContain("npm install react-email");
});
