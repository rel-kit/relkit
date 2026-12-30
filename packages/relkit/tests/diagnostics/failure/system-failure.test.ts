/** What the machine refused gets a code of its own, never the one of an internal error. */
import { expect, test } from "vitest";
import { systemFailure, wasNeverSent } from "../../../src/diagnostics/failure/index.js";

function native(code: string, fields: Record<string, unknown> = {}) {
  return Object.assign(new Error(code), { code, syscall: "open", path: "/app/x", ...fields });
}

test.each([
  ["EACCES", "RELKIT_FILE_ACCESS", "Permission was denied for /app/x."],
  ["ENOSPC", "RELKIT_DISK_FULL", "No space was left on the disk to write /app/x."],
  ["ENOENT", "RELKIT_FILE_MISSING", "The file /app/x does not exist."],
  ["ENOTDIR", "RELKIT_FILE_KIND", "A part of /app/x is a file, and a folder was expected."],
  ["EISDIR", "RELKIT_FILE_KIND", "/app/x is a folder, and a file was expected."],
  ["EMFILE", "RELKIT_FILES_LIMIT", "Too many files are open."],
])("%s is %s", (found, code, message) => {
  expect(systemFailure(native(found))).toMatchObject({ code, message, found });
});

test("a refused fetch names the server, under Node and under Bun", () => {
  const refused = native("ECONNREFUSED", {
    syscall: "connect",
    path: undefined,
    address: "127.0.0.1",
    port: 5432,
  });
  const underNode = new TypeError("fetch failed", { cause: new AggregateError([refused]) });
  expect(systemFailure(underNode)).toMatchObject({
    code: "RELKIT_CONNECTION_FAILED",
    message: "Could not connect to 127.0.0.1:5432.",
  });
  const underBun = Object.assign(new Error("Unable to connect."), {
    code: "ConnectionRefused",
    path: "http://localhost:9/x",
  });
  expect(systemFailure(underBun)?.message).toBe("Could not connect to localhost:9.");
});

test("a database client's wrappers give way to the address that refused", () => {
  const refused = native("ECONNREFUSED", {
    syscall: "connect",
    path: undefined,
    address: "127.0.0.1",
    port: 5432,
  });
  const tagged = (_tag: string, cause: Error) =>
    Object.assign(new Error("jobs.lease failed", { cause }), { _tag });
  const thrown = tagged("PostgresBackendError", tagged("SqlError", refused));

  expect(systemFailure(thrown)?.message).toBe("Could not connect to 127.0.0.1:5432.");
  expect(systemFailure(tagged("PaymentError", refused))).toBeUndefined();
});

test("only a request that reached no server was never sent", () => {
  expect(wasNeverSent(native("ECONNREFUSED", { syscall: "connect" }))).toBe(true);
  expect(wasNeverSent(native("ECONNRESET", { syscall: "read" }))).toBe(false);
  expect(wasNeverSent(new Error("timed out"))).toBe(false);

  const refused = native("ECONNREFUSED", { syscall: "connect" });
  const lost = native("ECONNRESET", { syscall: "read" });
  expect(wasNeverSent(new AggregateError([refused, refused]))).toBe(true);
  expect(wasNeverSent(new AggregateError([refused, lost]))).toBe(false);
  expect(wasNeverSent(new TypeError("fetch failed", { cause: refused }))).toBe(true);
});

test("another error with a cause keeps its own words", () => {
  const cause = native("ENOENT");
  expect(systemFailure(new Error("The plan is incomplete.", { cause }))).toBeUndefined();
});
