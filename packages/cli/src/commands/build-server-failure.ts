/**
 * Emits how a server names and logs a failure. The module helper is also used by the migrate entry;
 * the rest stands before the server's own `try`, so a failed start is logged by the same code.
 */

/** Names any caught error with a `RELKIT_*` code, and masks the secrets in its words. */
export const SERVER_FAILURE_HELPER_SOURCE = `
function failureFrom(error, code) {
  if (error?.name === "EnvResolutionError") {
    // "API_KEY: Required value is missing" would be masked as if it held the value of the key.
    const issues = error.issues.map((issue) => issue.code === "missing" ? issue.name + " is not set" : issue.name + " is not valid (" + issue.message + ")");
    return codedFailure({ code: "RELKIT_ENVIRONMENT_INVALID", message: "The environment of the application is not valid: " + issues.join(", ") + "." });
  }
  return failureOf(error) ?? systemFailure(error) ?? causeOf(error, code);
}
function issuesError(issues) {
  const failure = issuesFailure(issues[0].code, issues);
  return Object.assign(new Error(failure.message), { code: failure.code, failure });
}
`;

/** Logs through the sink of the environment; production writes one JSON line per record. */
export const SERVER_FAILURE_SOURCE = `const loggedCauses = new WeakSet();
function recordRuntimeFailure(component, message, error, source, { code = "RELKIT_UNEXPECTED_DEFECT", cleanup = false, functionId } = {}) {
  if (error !== null && typeof error === "object") loggedCauses.add(error);
  const failure = failureFrom(error, code);
  const record = {
    version: 2,
    signal: "log",
    timestamp: new Date().toISOString(),
    level: "error",
    component,
    message,
    fields: { code: failure.code, detail: failure.message, failure, ...(cleanup ? { cleanup } : {}), ...(environment !== "production" && process.env.RELKIT_DEV_LOGS === "1" ? { error: redactFailureDetail(error, undefined, 0, true) } : {}) },
    generationId,
    graphHash,
    source,
    ...(functionId === undefined ? {} : { functionId }),
  };
  // An application that captures no logs still says why it does not run.
  writeRuntimeLog(telemetry?.collect(record) ?? record);
}
function writeRuntimeLog(record) {
  if (record?.signal !== "log") return;
  if (environment === "production") stdoutJsonSink.write(record);
  else if (process.env.RELKIT_DEV_LOGS === "1") process.stdout.write("\\u001e" + JSON.stringify(record) + "\\n");
  else consoleHumanSink.write(formatHumanLog(record), record);
}
// A failed job attempt or event delivery has no response and no request line, so its record is the
// only sign of it: production writes it too, with its code and its IDs.
function backgroundFailureOptions() {
  return {
    plan,
    observability: telemetry,
    responseMapping: { mode: environment, ...(environment === "production" ? {} : { projectRoot: process.cwd() }) },
    effectLogger: { human: { write: (_line, record) => writeRuntimeLog(record) } },
  };
}
// The error that stopped the start is logged, then the process ends with status 1. relkit dev and
// the caller of an embedded handle report it themselves, and an error tracker still receives it.
async function failStart(error) {
  const reported = relkitMode.embedded === true || generationToken !== undefined;
  if (!reported && !loggedCauses.has(error)) recordRuntimeFailure("runtime.lifecycle", "Application startup failed", error, "direct", { code: "RELKIT_APP_START_FAILED" });
  try {
    await runtimeOwner.shutdown(async () => {});
  } catch (cleanupError) {
    recordRuntimeFailure("runtime.lifecycle", "Runtime cleanup failed", cleanupError, "direct", { cleanup: true });
  }
  if (reported || ["uncaughtException", "uncaughtExceptionMonitor"].some((name) => process.listenerCount(name) > 0)) throw error;
  await endProcess(1);
}
// A slow reader of the log still gets the last record: the process waits for it, up to a second.
async function endProcess(status) {
  await new Promise((resolve) => {
    setTimeout(resolve, 1000);
    process.stdout.end(resolve);
  });
  process.exit(status);
}
`;
