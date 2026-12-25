/**
 * A client that leaves while the development proxy writes its answer does not end `relkit dev`.
 * The proxy is a child process, so a crash fails the test and leaves the runner alone.
 */
import { expect, test } from "bun:test";
import { connect } from "node:net";
import { join } from "node:path";

/** Sends one request and leaves after a while, whatever came back. */
function leave(port: number, after: number): Promise<void> {
  return new Promise((resolve) => {
    const socket = connect(port, "127.0.0.1", () =>
      socket.write("GET / HTTP/1.1\r\nHost: relkit\r\n\r\n"),
    );
    // A proxy that is gone refuses or resets; the test asks it afterwards.
    socket.on("error", () => undefined);
    socket.on("close", () => resolve());
    setTimeout(() => socket.destroy(), after);
  });
}

test("clients that leave as their answer is written do not end the proxy", async () => {
  const ready = Promise.withResolvers<number>();
  const child = Bun.spawn(["bun", join(import.meta.dir, "leaving-client.fixture.ts")], {
    stdio: ["ignore", "ignore", "ignore"],
    ipc: (message: { port: number }) => ready.resolve(message.port),
  });
  try {
    const port = await ready.promise;
    for (let round = 0; round < 80 && child.exitCode === null; round += 1)
      await Promise.all(
        Array.from({ length: 6 }, (_, client) => leave(port, 38 + ((round * 6 + client) % 16))),
      );
    expect([child.exitCode, child.signalCode]).toEqual([null, null]);
    expect(await (await fetch(`http://127.0.0.1:${port}/`)).json()).toEqual({ ok: true });
  } finally {
    child.kill("SIGKILL");
    await child.exited;
  }
}, 30_000);
