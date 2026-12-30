/** The cause printed where the words of a provider's own error may hold a secret. */
import { expect, test } from "vitest";
import { namedCause } from "../../src/contracts/named-cause.js";
import { createFailure } from "../../src/diagnostics/failure/index.js";

const CODE = "RELKIT_PROVIDER_READINESS_FAILED";
const SECRET = "password=hunter2 of ada@example.com";

test("an error of a provider keeps its kind, code and status, and none of its words", () => {
  const thrown = Object.assign(new TypeError(SECRET), { code: "28P01", status: 401 });
  const cause = namedCause(thrown, CODE);

  expect(cause).toMatchObject({ code: CODE });
  expect(cause.message).toContain("TypeError");
  expect(cause.message).toContain("401");
  expect(JSON.stringify(cause)).not.toMatch(/hunter2|ada@example/u);
});

test("a refused connection says what could not be reached", () => {
  const refused = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:6379"), {
    code: "ECONNREFUSED",
    syscall: "connect",
    address: "127.0.0.1",
    port: 6379,
  });

  expect(namedCause(refused, CODE).message).toContain("6379");
});

test("a failure of RelKit keeps its sentence and loses its own causes", () => {
  const failure = createFailure({
    code: "RELKIT_PROVIDER_CONSTRUCTION_FAILED",
    message: "The URL is not valid.",
    causes: [createFailure({ code: CODE, message: SECRET })],
  });
  const cause = namedCause(Object.assign(new Error("x"), { failure }), CODE);

  expect(JSON.stringify(cause)).not.toContain("hunter2");
});

test("an error that wraps one of RelKit does not keep its own words", () => {
  const inner = Object.assign(new Error("Inside."), { code: "RELKIT_REDIS_FAILED" });
  const cause = namedCause(new Error(SECRET, { cause: inner }), CODE);

  expect(JSON.stringify(cause)).not.toMatch(/hunter2|ada@example/u);
});

test.each([[undefined], [null], ["text"], [42], [{}]])("%j still gives a sentence", (thrown) => {
  expect(namedCause(thrown, CODE).message).toMatch(/\.$/u);
});
