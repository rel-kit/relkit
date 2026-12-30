/** Checks how records are built, masked and read back off errors. */
import { describe, expect, it } from "vitest";
import {
  causeOf,
  CodedError,
  createFailure,
  failureOf,
  isFailure,
  redactFailure,
} from "../../../src/diagnostics/failure/index.js";

class ProjectError extends CodedError<"RELKIT_PROJECT_REQUIRED"> {
  constructor() {
    super({
      code: "RELKIT_PROJECT_REQUIRED",
      message: "No package.json was found.",
      found: "none",
      fix: { text: "Run it in a project." },
    });
  }
}

const coded = (code: string, message: string, cause?: Error) =>
  Object.assign(new Error(message, { cause }), { code });

describe("createFailure", () => {
  it("defaults to an error and keeps the caller's fields", () => {
    expect(createFailure({ code: "RELKIT_A", message: "It failed." })).toEqual({
      code: "RELKIT_A",
      message: "It failed.",
      severity: "error",
    });
  });

  it("masks causes and output, with the declared secrets", () => {
    const record = createFailure(
      {
        code: "RELKIT_A",
        message: "It failed.",
        causes: [createFailure({ code: "RELKIT_B", message: "postgres://a:b@db refused" })],
        output: { source: "bun install", text: "seen whale-1" },
      },
      ["whale-1"],
    );

    expect(record.causes?.[0]?.message).toBe("postgres://***@db refused");
    expect(record.output).toEqual({ source: "bun install", text: "seen ***" });
  });
});

describe("redactFailure", () => {
  it("masks every text field and keeps the places", () => {
    const secret = "whale-1";
    const record = redactFailure(
      createFailure({
        code: "RELKIT_A",
        message: secret,
        headline: secret,
        frame: secret,
        found: secret,
        expected: secret,
        suggestion: secret,
        outcome: secret,
        where: { file: "src/a.ts", line: 1, column: 2, owner: "project" },
        related: [{ file: "src/b.ts", message: secret }, { file: "src/c.ts" }],
      }),
      [secret],
    );

    expect(JSON.stringify(record)).not.toContain(secret);
    expect(record.where).toEqual({ file: "src/a.ts", line: 1, column: 2, owner: "project" });
    expect(record.related).toEqual([{ file: "src/b.ts", message: "***" }, { file: "src/c.ts" }]);
  });
});

describe("failureOf", () => {
  it("reads the record a coded error carries", () => {
    const error = new ProjectError();

    expect(error).toMatchObject({
      code: "RELKIT_PROJECT_REQUIRED",
      message: "No package.json was found.",
    });
    expect(failureOf(error)).toEqual(error.failure);
  });

  it("keeps the words of an error without a code around those of its cause", () => {
    const wrapped = failureOf(
      new Error("The server did not start.", { cause: new ProjectError() }),
    );

    expect(wrapped).toMatchObject({
      code: "RELKIT_PROJECT_REQUIRED",
      message: "The server did not start.",
      causes: [{ message: "No package.json was found.", fix: { text: "Run it in a project." } }],
    });
  });

  it("masks a carried record too, with the declared secrets", () => {
    const failure = createFailure({
      code: "RELKIT_A",
      message: "postgres://a:b@db refused whale-1",
      found: "whale-1",
      fix: { text: "Change whale-1.", command: "login --token=abc" },
    });
    const text = JSON.stringify(causeOf({ failure }, "RELKIT_B", ["whale-1"]));

    expect(text).not.toMatch(/whale-1|a:b|abc/u);
  });

  it("reads each record of a chain once", () => {
    let reads = 0;
    const carrier = {
      get failure() {
        reads += 1;

        return createFailure({ code: "RELKIT_A", message: "It failed." });
      },
    };
    failureOf(carrier);

    expect(reads).toBe(1);
  });

  it("builds a record from a RelKit code and keeps its cause", () => {
    expect(failureOf(coded("RELKIT_A", "outer", coded("RELKIT_B", "inner")))).toEqual({
      code: "RELKIT_A",
      message: "outer",
      severity: "error",
      causes: [{ code: "RELKIT_B", message: "inner", severity: "error" }],
    });
  });

  it("has none for a native code, a plain value or a cycle", () => {
    const cycle = new Error("round");
    cycle.cause = cycle;

    expect(failureOf(coded("ENOENT", "no such file"))).toBeUndefined();
    expect(failureOf("text")).toBeUndefined();
    expect(failureOf(null)).toBeUndefined();
    expect(failureOf(cycle)).toBeUndefined();
  });
});

describe("causeOf", () => {
  it("gives a value without a code the wrapper's code and masks it", () => {
    expect(causeOf(new Error("password=hunter2"), "RELKIT_A")).toEqual({
      code: "RELKIT_A",
      message: "password=***",
      severity: "error",
    });
    expect(causeOf("refused", "RELKIT_A").message).toBe("refused");
  });

  it("names an error without a message, and joins the parts of an aggregate", () => {
    expect(causeOf(new TypeError(), "RELKIT_A").message).toBe("TypeError");
    expect(causeOf(new AggregateError([new Error("a"), new Error("b")]), "RELKIT_A").message).toBe(
      "a; b",
    );
  });

  it("keeps the record of a coded error", () => {
    expect(causeOf(new ProjectError(), "RELKIT_A").code).toBe("RELKIT_PROJECT_REQUIRED");
  });
});

describe("isFailure", () => {
  it("accepts a parsed record and refuses other values", () => {
    expect(isFailure(JSON.parse(JSON.stringify(new ProjectError().failure)))).toBe(true);
    expect(isFailure({ code: "RELKIT_A", message: "x", severity: "loud" })).toBe(false);
    expect(isFailure(undefined)).toBe(false);
  });
});
