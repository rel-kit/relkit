/** Repeats release commands that the package registry left without an answer. */
import { command } from "./release-check-support.js";

/**
 * Runs an idempotent command that reads the package registry. Bun waits without a limit of its own
 * for a registry connection that stops answering, so an attempt that runs out of time is repeated
 * on new connections; any other failure is final.
 * @param executable - Command. @param args - Arguments. @param cwd - Working directory.
 * @param attemptMs - Limit of one attempt. @param attempts - Most attempts.
 * @returns Standard output of the attempt that finished.
 */
export async function registryCommand(
  executable: string,
  args: string[],
  cwd: string,
  attemptMs: number,
  attempts = 3,
): Promise<string> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await command(executable, args, cwd, attemptMs);
    } catch (cause) {
      const stalled =
        cause instanceof Error && cause.message.startsWith("Release command timed out");
      if (!stalled || attempt >= attempts) throw cause;
      console.error(`Registry command stalled; attempt ${attempt + 1} of ${attempts}`);
    }
  }
}
