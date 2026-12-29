/**
 * The generated development server holds a request's error record until the request completes, and
 * prints it right above the request line, so the two appear together. An error logged for that request after it completed must
 * be printed at once: nothing would release it later.
 */
import { expect, test } from "bun:test";
import {
  serverHttpSource,
  type ServerSourceConfiguration,
} from "../../src/commands/build-server-http.js";
import { SERVER_RUNTIME_SUPPORT_SOURCE } from "../../src/commands/build-server-runtime-support.js";

interface LogRecord {
  readonly signal: string;
  readonly level: string;
  readonly requestId?: string;
  readonly message: string;
}

/** Evaluates the holding functions of the generated source against a recording writer. */
function holding(printed: string[]) {
  const start = SERVER_RUNTIME_SUPPORT_SOURCE.indexOf("const heldHttpLogs");
  const end = SERVER_RUNTIME_SUPPORT_SOURCE.indexOf("function healthResponse");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  const build = new Function(
    "writeRuntimeLog",
    `${SERVER_RUNTIME_SUPPORT_SOURCE.slice(start, end)}\nreturn { holdHttpLogs, writeHttpLog, releaseHttpLogs };`,
  );
  return build((record: LogRecord) => printed.push(record.message)) as {
    readonly holdHttpLogs: (requestId: string) => void;
    readonly writeHttpLog: (record: LogRecord) => void;
    readonly releaseHttpLogs: (requestId: string) => void;
  };
}

const error = (requestId: string, message: string): LogRecord => ({
  signal: "log",
  level: "error",
  requestId,
  message,
});

test("an error is held until its request completes", () => {
  const printed: string[] = [];
  const logs = holding(printed);
  logs.holdHttpLogs("request-1");
  logs.writeHttpLog(error("request-1", "failed query"));
  expect(printed).toEqual([]);
  logs.releaseHttpLogs("request-1");
  expect(printed).toEqual(["failed query"]);
});

test("an error logged after its request completed is printed at once", () => {
  const printed: string[] = [];
  const logs = holding(printed);
  logs.holdHttpLogs("request-2");
  logs.releaseHttpLogs("request-2");
  logs.writeHttpLog(error("request-2", "background work failed"));
  expect(printed).toEqual(["background work failed"]);
});

test("an error of a request without a request line is printed at once", () => {
  const printed: string[] = [];
  holding(printed).writeHttpLog(error("control-plane", "no session"));
  expect(printed).toEqual(["no session"]);
});

test("the errors of parallel requests stay with their own request", () => {
  const printed: string[] = [];
  const logs = holding(printed);
  logs.holdHttpLogs("request-3");
  logs.holdHttpLogs("request-4");
  logs.writeHttpLog(error("request-3", "3 failed"));
  logs.writeHttpLog(error("request-4", "4 failed"));
  logs.writeHttpLog(error("request-3", "3 failed again"));
  logs.releaseHttpLogs("request-4");
  printed.push("4 line");
  logs.releaseHttpLogs("request-3");
  printed.push("3 line");

  expect(printed).toEqual(["4 failed", "4 line", "3 failed", "3 failed again", "3 line"]);
});

test("the generated server releases a request's errors before its request line", () => {
  const source = serverHttpSource({ apiDocs: {} } as ServerSourceConfiguration);
  const release = source.indexOf("releaseHttpLogs(event.requestId)");

  expect(release).toBeGreaterThan(-1);
  expect(release).toBeLessThan(source.indexOf("writeRuntimeLog(telemetry.collect"));
});
