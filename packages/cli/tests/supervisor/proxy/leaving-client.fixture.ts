/**
 * A worker and the development proxy in front of it, in a process of their own for
 * `leaving-client.bun.test.ts`. The worker answers 40 ms after the request, when the client leaves.
 */
import { createSupervisorProxy } from "../../../src/supervisor/proxy.js";

const worker = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: async () => {
    await Bun.sleep(40);
    return Response.json({ ok: true });
  },
});
const proxy = createSupervisorProxy({ port: 0 });
await proxy.listen();
proxy.switchTarget({ token: { sourceToken: 1, generationToken: 1 }, port: worker.port! });
process.send?.({ port: proxy.port });
