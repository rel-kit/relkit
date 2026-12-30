import { expect, test } from "bun:test";
import { assertPortAvailable } from "./src/commands/port-availability";

test("identifies occupied ports and their CLI override", async () => {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response(),
  });
  try {
    await expect(assertPortAvailable(server.port, "127.0.0.1", "--port")).rejects.toMatchObject({
      code: "RELKIT_PORT_IN_USE",
      message: expect.stringContaining(`Port ${server.port} on 127.0.0.1 is already in use by `),
      failure: { fix: { text: expect.stringContaining("--port") } },
    });
  } finally {
    await server.stop(true);
  }
});
