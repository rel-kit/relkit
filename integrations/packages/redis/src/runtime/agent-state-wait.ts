/** Waiting for a change of one agent thread on Redis. */
import { createRedisClient } from "./client.js";

/**
 * Blocks on a thread's notification stream until `recheck` holds, the deadline passes or the
 * signal aborts. Each wait uses its own connection, because XREAD BLOCK holds it.
 */
export async function waitForChange(
  options: Parameters<typeof createRedisClient>[0],
  streamKey: string,
  recheck: () => Promise<boolean>,
  deadlineMs: number,
  signal: AbortSignal,
): Promise<void> {
  while (!signal.aborted && Date.now() < deadlineMs) {
    const client = createRedisClient(options);
    const abort = (): void => client.close();
    signal.addEventListener("abort", abort, { once: true });
    try {
      await client.connect();
      const tail = await client.command("XREVRANGE", [streamKey, "+", "-", "COUNT", "1"]);
      const id = Array.isArray(tail) && Array.isArray(tail[0]) ? String(tail[0][0]) : "0-0";
      if (await recheck()) return;
      const block = Math.min(1_000, Math.max(1, deadlineMs - Date.now()));
      await client.command("XREAD", [
        "BLOCK",
        String(block),
        "COUNT",
        "1",
        "STREAMS",
        streamKey,
        id,
      ]);
      if (await recheck()) return;
    } catch (error) {
      if (signal.aborted) throw signal.reason;
      await sleep(Math.min(250, Math.max(0, deadlineMs - Date.now())));
      void error;
    } finally {
      signal.removeEventListener("abort", abort);
      client.close();
    }
  }
  if (signal.aborted) throw signal.reason;
}

/** Waits without blocking the event loop. @param milliseconds - Delay. @returns After the delay. */
function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
