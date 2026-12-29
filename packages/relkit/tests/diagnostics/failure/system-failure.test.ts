/** What the machine refused gets a code of its own, never the one of an internal error. */
import { expect, test } from "vitest";
import { systemFailure } from "../../../src/diagnostics/failure/index.js";

function native(code: string, fields: Record<string, unknown> = {}) {
  return Object.assign(new Error(code), { code, syscall: "open", path: "/app/x", ...fields });
}

test.each([
  ["EACCES", "RELKIT_FILE_ACCESS", "Permission was denied for /app/x."],
  ["ENOSPC", "RELKIT_DISK_FULL", "No space was left on the disk to write /app/x."],
  ["ENOENT", "RELKIT_FILE_MISSING", "The file /app/x does not exist."],
  ["ENOTDIR", "RELKIT_PATH_INVALID", "A part of /app/x is a file, and a folder was expected."],
  ["EISDIR", "RELKIT_PATH_INVALID", "/app/x is a folder, and a file was expected."],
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

test("another error with a cause keeps its own words", () => {
  const cause = native("ENOENT");
  expect(systemFailure(new Error("The plan is incomplete.", { cause }))).toBeUndefined();
});
