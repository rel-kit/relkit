/**
 * Checks the answers the Bun adapter gives to `Bun.serve`: what the client gets for each kind of
 * body, and that a client which leaves while its answer is written does not end the server. The
 * server is a child process, so a crash fails a test and leaves the runner alone.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { get as httpGet } from "node:http";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const FIXTURE = fileURLToPath(new URL("./fixtures/answer-server.ts", import.meta.url));
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** What the bodies and the request records of the fixture saw. */
interface FixtureState {
  readonly cancelled: number;
  readonly pulls: number;
  readonly lifecycle: readonly string[];
}

async function start(): Promise<{ child: ChildProcess; port: number }> {
  const child = spawn("bun", [FIXTURE], { stdio: ["ignore", "ignore", "ignore", "ipc"] });
  const port = await new Promise<number>((resolve, reject) => {
    child.once("message", (message) => resolve((message as { port: number }).port));
    child.once("exit", (code) => reject(new Error(`The fixture stopped with ${code}.`)));
  });
  return { child, port };
}

/** Sends one request, leaves after a while and gives what came until then. */
function leave(port: number, path: string, after: number): Promise<string> {
  return new Promise((resolve) => {
    let answer = "";
    const socket = connect(port, "127.0.0.1", () =>
      socket.write(`GET ${path} HTTP/1.1\r\nHost: relkit\r\n\r\n`),
    );
    socket.on("data", (data) => (answer += data.toString("latin1")));
    // A server that is gone refuses or resets; the caller asks it afterwards.
    socket.on("error", () => undefined);
    socket.on("close", () => resolve(answer));
    setTimeout(() => socket.destroy(), after);
  });
}

/** Gives the body of an answer to `Connection: close`, once the server closed the connection. */
function untilClosed(port: number, path: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const request = httpGet({ port, path, host: "127.0.0.1", agent: false }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.socket.on("close", () => resolve(Buffer.concat(chunks)));
    });
    request.on("error", reject);
  });
}

describe("answers of the Bun adapter", () => {
  let server: { child: ChildProcess; port: number };
  const get = (path: string, init?: RequestInit) =>
    fetch(`http://127.0.0.1:${server.port}${path}`, init);
  const state = async () => (await (await get("/state")).json()) as FixtureState;

  beforeAll(async () => {
    server = await start();
  });
  afterAll(() => void server.child.kill("SIGKILL"));

  test("keep status, headers and length", async () => {
    const small = await get("/small");
    expect(small.status).toBe(201);
    expect(small.headers.get("x-kept")).toBe("yes");
    expect(small.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
    expect(small.headers.get("content-length")).toBe("2");
    expect(small.headers.get("content-type")).toBeNull();
    expect(await small.text()).toBe("ok");

    const head = await get("/plain", { method: "HEAD" });
    expect([head.status, head.headers.get("content-length")]).toEqual([200, "2"]);
    expect(await head.text()).toBe("");
  });

  test("keep an empty body empty", async () => {
    expect((await get("/null")).status).toBe(204);
    const ended = await get("/ended");
    expect([ended.status, await ended.text()]).toEqual([200, ""]);
  });

  test("keep a body over the read-ahead limit complete and in order", async () => {
    const letters = Array.from({ length: 8 }, (_, n) => String.fromCharCode(97 + n).repeat(30_000));
    expect((await (await get("/large")).text()) === letters.join("")).toBe(true);
  });

  test("keep compressed, text and file bodies", async () => {
    expect(await (await get("/gzip")).text()).toBe("squeezed");
    const plain = await get("/plain");
    expect(plain.headers.get("content-type")).toMatch(/^text\/plain/);

    // Bun gives a file its type and length only while it still is a file.
    const file = await get("/file");
    expect(file.headers.get("content-type")).toMatch(/javascript|typescript/);
    expect(Number(file.headers.get("content-length"))).toBe((await file.text()).length);
    const range = await get("/range");
    expect([range.status, range.headers.get("content-range")]).toEqual([206, "bytes 0-2/*"]);
    expect(await range.text()).toBe("/**");
  });

  test("send the first event before there is a second", async () => {
    const reader = (await get("/events")).body!.getReader();
    const event = async () => new TextDecoder().decode((await reader.read()).value);
    expect(await event()).toBe("data: first\n\n");
    await get("/release");
    expect(await event()).toBe("data: second\n\n");
    expect((await reader.read()).done).toBe(true);
  });

  test("read ahead no further than the limit", async () => {
    // Three chunks pass 64 KB; the source prepares one more by itself.
    const { ahead } = (await (await get("/ahead")).json()) as { ahead: number };
    expect(ahead).toBeLessThanOrEqual(4);
  });

  test("end a body that fails after what it sent", async () => {
    const [first, later] = await Promise.all(
      ["/fails-first", "/fails-later"].map((path) => leave(server.port, path, 200)),
    );
    expect(first).not.toContain("ok");
    expect(later).toContain("ok");
    expect(await (await get("/alive")).text()).toBe("ok");
  });

  test("close the connection when the client asked for it", async () => {
    const bodies = await Promise.all(
      ["/small", "/cut-ready", "/cut-turns", "/length"].map((path) =>
        untilClosed(server.port, path),
      ),
    );
    expect(bodies.map(String)).toEqual(["ok", "{}", "{}", "ok"]);
    expect(gunzipSync(await untilClosed(server.port, "/gzip")).toString()).toBe("squeezed");
  });

  test("cancel the source once when the client leaves", async () => {
    const before = await state();
    await leave(server.port, "/open", 100);
    await expect.poll(async () => (await state()).cancelled).toBe(before.cancelled + 1);
    await wait(50);
    const after = await state();
    expect(after.cancelled).toBe(before.cancelled + 1);
    expect(after.lifecycle).toEqual(["request.started", "request.cancelled"]);
  });

  test("cancel the source of an answer that comes after the client left", async () => {
    const before = await state();
    await leave(server.port, "/late", 50);
    await expect.poll(async () => (await state()).cancelled).toBe(before.cancelled + 1);
  });
});

test.each(["/cut-ready", "/cut-turn", "/cut-turns", "/cut-live"])(
  "a client that leaves as its answer is written does not end the server: %s",
  async (path) => {
    const { child, port } = await start();
    try {
      // The answer is written 40 ms after the request; the clients leave around that moment.
      for (let round = 0; round < 60 && child.exitCode === null; round += 1)
        await Promise.all(
          Array.from({ length: 6 }, (_, client) =>
            leave(port, path, 38 + ((round * 6 + client) % 14)),
          ),
        );
      expect([child.exitCode, child.signalCode]).toEqual([null, null]);
      expect(await (await fetch(`http://127.0.0.1:${port}/alive`)).text()).toBe("ok");
    } finally {
      child.kill("SIGKILL");
    }
  },
  30_000,
);
