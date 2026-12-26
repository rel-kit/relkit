/**
 * Checks that a client which is still sending its body gets the answer that closes the connection,
 * and not a dropped connection. Delete it together with `src/runtime/bun/closing-answer.ts`.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { request as httpRequest } from "node:http";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";

const FIXTURE = fileURLToPath(new URL("./fixtures/closing-server.ts", import.meta.url));
const PART = Buffer.alloc(65_536, 120);

/** One upload: where it goes, how much it sends and whether it declares its length. */
interface Upload {
  readonly path: string;
  readonly parts: number;
  readonly declared: boolean;
  /** Leaves the body without an end. */
  readonly stalls?: boolean;
  /** Replaces the `Host` header. */
  readonly host?: string;
}

let child: ChildProcess;
let port = 0;

beforeAll(async () => {
  child = spawn("bun", [FIXTURE], { stdio: ["ignore", "ignore", "ignore", "ipc"] });
  port = await new Promise<number>((resolve, reject) => {
    child.once("message", (message) => resolve((message as { port: number }).port));
    child.once("exit", (code) => reject(new Error(`The fixture stopped with ${code}.`)));
  });
});
afterAll(() => void child.kill("SIGKILL"));

/** Sends a body as fast as the socket takes it, and gives the status and size, or the error. */
function send({ path, parts, declared, stalls = false, host }: Upload): Promise<string> {
  return new Promise((resolve) => {
    const copies = path.startsWith("/copy");
    let answered = false;
    const headers = {
      ...(declared ? { "content-length": String(parts * PART.length) } : {}),
      ...(host === undefined ? {} : { host }),
    };
    const outgoing = httpRequest(
      { host: "127.0.0.1", port, path, method: "POST", headers },
      (incoming) => {
        answered = true;
        let size = 0;
        incoming.on("data", (chunk: Buffer) => (size += chunk.length));
        incoming.on("error", (error) => resolve(error.message));
        incoming.on("end", () => {
          resolve(copies ? `${incoming.statusCode} ${size}` : `${incoming.statusCode}`);
          outgoing.destroy();
        });
      },
    );
    outgoing.on("error", (error: NodeJS.ErrnoException) => resolve(error.code ?? error.message));

    let sent = 0;
    const last = stalls ? parts - 1 : parts;
    const write = () => {
      while ((copies || !answered) && sent < last) {
        sent += 1;
        if (!outgoing.write(PART)) return void outgoing.once("drain", write);
      }
      if (sent === parts) outgoing.end();
    };
    write();
  });
}

for (const [status, target] of [
  ["413", { path: "/echo" }],
  ["503", { path: "/not-ready" }],
  ["400", { path: "/echo", host: "bad host" }],
] as const)
  for (const declared of [true, false])
    test(`${status} reaches a client that still sends a ${declared ? "declared" : "chunked"} body`, async () => {
      const outcomes: string[] = [];
      for (let run = 0; run < 100; run++)
        outcomes.push(await send({ ...target, parts: 48, declared }));

      expect(outcomes.filter((outcome) => outcome !== status)).toEqual([]);
    }, 30_000);

for (const [status, path, parts, declared] of [
  ["413", "/echo", 48, true],
  ["413", "/echo", 48, false],
  ["503", "/not-ready", 2, false],
] as const)
  test(`a client that stops a ${declared ? "declared" : "chunked"} body waits only briefly for its ${status}`, async () => {
    const started = performance.now();

    expect(await send({ path, parts, declared, stalls: true })).toBe(status);
    // One wait of 500 ms, not one for the application and one for the listener.
    expect(performance.now() - started).toBeLessThan(900);
  });

for (const copy of ["same", "clone", "rewrapped"])
  for (const declared of [true, false])
    test(`a handler that sends a ${declared ? "declared" : "chunked"} body back gets all of it: ${copy}`, async () => {
      const copied = await send({ path: `/copy/${copy}`, parts: 16, declared });

      expect(copied).toBe(`200 ${16 * PART.length}`);
    });
