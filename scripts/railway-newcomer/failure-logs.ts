/**
 * Prints a platform's recent logs after a failed newcomer deploy, led by its first `RELKIT_*` line,
 * so the test's output names why the app did not start: a startup failure is logged only on the
 * platform. The walkthrough's `failureReason()` and the workflows' issue steps pick up the
 * `<label>: error RELKIT_…` line.
 */

/**
 * Reads and prints the logs.
 * @param log - Progress output.
 * @param label - Name of the logs, such as "Railway deploy logs".
 * @param read - Reads the recent log lines, one record per line.
 * @returns Completion; a failure to read the logs is reported and never hides the original error.
 */
export async function printFailureLogs(
  log: (message: string) => void,
  label: string,
  read: () => Promise<string>,
): Promise<void> {
  const logs = await read().catch((error: unknown) => {
    log(`Could not read the ${label}: ${String(error)}`);
    return "";
  });
  const lines = logs.split("\n").filter((line) => line.trim() !== "");
  const coded = lines.filter((line) => /RELKIT_[A-Z0-9_]+/u.test(line));
  const first = coded.find((line) => /error/iu.test(line)) ?? coded[0];
  const code = first === undefined ? undefined : /RELKIT_[A-Z0-9_]+/u.exec(first)?.[0];
  if (first !== undefined && code !== undefined)
    log(`${label}: error ${code}: ${first.trim().slice(0, 300)}`);
  if (lines.length > 0)
    log(`Last ${label.replace(/s$/u, "")} lines:\n${lines.slice(-50).join("\n")}`);
}
