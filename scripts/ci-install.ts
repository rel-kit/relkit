/**
 * Installs the workspace from the frozen lockfile in CI. Bun sometimes stops making progress while it
 * resolves dependencies and then uses up the job's whole time limit, so each attempt has a limit, and
 * an attempt that reaches it is stopped and repeated once. A failing install is not repeated.
 *
 *   bun scripts/ci-install.ts
 *
 * It runs before the dependencies exist, so it imports nothing from them.
 */

/** Time one attempt may take; an install on a runner takes less than a minute. */
export const ATTEMPT_LIMIT_MS = 4 * 60_000;

/** Attempts before the job fails. */
const ATTEMPTS = 2;

/**
 * Runs one attempt in its own process group, so that a stopped install leaves no process behind.
 * @param command - Command and its arguments. @param limitMs - Time the attempt may take.
 * @returns The exit code, or undefined when the attempt reached the limit.
 */
async function attempt(command: readonly string[], limitMs: number): Promise<number | undefined> {
  const child = Bun.spawn([...command], {
    detached: true,
    stdio: ["ignore", "inherit", "inherit"],
  });
  let stopped = false;
  const timer = setTimeout(() => {
    stopped = true;
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch (cause) {
      // The install ended by itself between the limit and the signal.
      if ((cause as NodeJS.ErrnoException).code !== "ESRCH") throw cause;
    }
  }, limitMs);
  const code = await child.exited;
  clearTimeout(timer);
  return stopped && code !== 0 ? undefined : code;
}

/**
 * Runs the install, and once more when it reaches the limit.
 * @param command - Command and its arguments. @param limitMs - Time one attempt may take.
 * @returns The exit code of the install; 124 when every attempt reached the limit.
 */
export async function boundedInstall(command: readonly string[], limitMs: number): Promise<number> {
  for (let count = 1; count <= ATTEMPTS; count++) {
    const code = await attempt(command, limitMs);
    if (code !== undefined) return code;
    console.log(
      `::warning::The install did not finish in ${limitMs / 1000} s and was stopped (attempt ${count} of ${ATTEMPTS}).`,
    );
  }
  return 124;
}

if (import.meta.main)
  process.exit(
    await boundedInstall([process.execPath, "install", "--frozen-lockfile"], ATTEMPT_LIMIT_MS),
  );
