/** A Redis that a test can lose, as a network does: refused, or open and never answering. */
import type { Socket } from "bun";

/**
 * Redis behind a port of its own.
 * @param url - The server's URL.
 * @returns The URL of the port; `cut` closes it, and `hang` leaves it open without an answer.
 */
export function proxyOf(url: string) {
  const { hostname, port } = new URL(url);
  const pairs = new Map<Socket, Promise<Socket>>();
  let silent = false;
  const listener = Bun.listen({
    hostname: "127.0.0.1",
    port: 0,
    socket: {
      open: (client) => {
        const upstream = Bun.connect({
          hostname,
          port: Number(port),
          socket: {
            data: (_socket, bytes) => void (silent || client.write(bytes)),
            close: () => void client.end(),
          },
        });
        pairs.set(client, upstream);
      },
      data: async (client, bytes) => void (await pairs.get(client))?.write(new Uint8Array(bytes)),
      close: (client) => void pairs.get(client)?.then((upstream) => upstream.end()),
    },
  });
  return {
    url: `redis://127.0.0.1:${listener.port}`,
    cut: () => listener.stop(true),
    hang: () => {
      silent = true;
    },
  };
}
