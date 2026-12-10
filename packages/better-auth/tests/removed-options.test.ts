/** The Better Auth options form of `defineBetterAuthService`, removed in 1.0.0, is refused. */
import { expect, test } from "bun:test";
import { betterAuth } from "better-auth";
import { defineBetterAuthService } from "../src/index.ts";

const settings = {
  secret: "removed-test-secret-removed-test-secret-removed",
  baseURL: "http://localhost",
  emailAndPassword: { enabled: true },
} as const;

test("the options form is refused and names the replacement", () => {
  expect(() => defineBetterAuthService(settings as never)).toThrow(
    "defineBetterAuthService takes { auth }, the instance betterAuth() returns; the Better Auth options form was removed in 1.0.0.",
  );
});

test("the instance form builds the service", () => {
  const service = defineBetterAuthService({ auth: betterAuth(settings) });
  expect(typeof service.handler).toBe("function");
});
