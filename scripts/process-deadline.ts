/**
 * A hard deadline for a long verification script. `Effect.timeout` cannot interrupt an
 * uninterruptible step, so a promise inside one that never settles would hold the script open with
 * no output; this deadline ends the process instead, with a message that says so.
 */

/**
 * Exits the process with status 1 when it is still running after `milliseconds`.
 * @param name - What is running, for the message.
 * @param milliseconds - How long the run may take.
 * @returns A function that cancels the deadline once the run has finished.
 */
export function exitAfterDeadline(name: string, milliseconds: number): () => void {
  const timer = setTimeout(() => {
    process.stderr.write(
      `${name} did not finish within ${Math.round(milliseconds / 1000)} s and was stopped. ` +
        "The last logged step is the one that did not return.\n",
    );
    process.exit(1);
  }, milliseconds);
  timer.unref();
  return () => clearTimeout(timer);
}
