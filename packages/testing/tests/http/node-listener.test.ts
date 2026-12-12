/**
 * `createTestHttpListener` on Node: Vitest runs this file on Node, where the listener serves the
 * application with `node:http`. It checks the handle's shape, request and response round trips
 * (bodies, headers, every `Set-Cookie`, streaming), that a client disconnect aborts the request
 * signal, and the close contract: idempotent, waits for open requests, fails past its deadline.
 */
import { Server } from "node:http";
import { request as rawRequest } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { createTestHttpListener, type TestHttpListener } from "../../src/http-listener.js";

const open: TestHttpListener[] = [];
afterEach(async () => {
  for (const listener of open.splice(0)) await listener.close().catch(() => undefined);
});

/**
 * Starts a listener and closes it after the test.
 * @param fetch - Application handler.
 * @param options - Listener options.
 * @returns The listener.
 */
async function listen(
  fetch: (request: Request) => Response | Promise<Response>,
  options: Parameters<typeof createTestHttpListener>[1] = {},
): Promise<TestHttpListener> {
  const listener = await createTestHttpListener({ fetch }, options);
  open.push(listener);
  return listener;
}

describe("createTestHttpListener on Node", () => {
  it("runs on Node and returns the listener handle", async () => {
    expect(process.versions.bun).toBeUndefined();
    const listener = await listen(() => new Response("ok"), { purpose: "stream" });
    expect(Object.isFrozen(listener)).toBe(true);
    expect(listener.purpose).toBe("stream");
    expect(listener.server).toBeInstanceOf(Server);
    expect(listener.url.href).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
    expect(listener.url.port).not.toBe("0");
  });

  it("passes the method, URL, headers and body, and returns status, headers and cookies", async () => {
    const listener = await listen(async (request) => {
      const headers = new Headers({ "x-method": request.method, "x-path": request.url });
      headers.append("set-cookie", "a=1");
      headers.append("set-cookie", "b=2");
      headers.set("x-echo", request.headers.get("x-test") ?? "");
      return new Response(await request.text(), { status: 201, statusText: "Made", headers });
    });
    const response = await listener.request("/items?id=7", {
      method: "POST",
      headers: { "x-test": "yes" },
      body: "payload",
    });
    expect(response.status).toBe(201);
    expect(response.statusText).toBe("Made");
    expect(await response.text()).toBe("payload");
    expect(response.headers.get("x-method")).toBe("POST");
    expect(response.headers.get("x-path")).toBe(new URL("/items?id=7", listener.url).href);
    expect(response.headers.get("x-echo")).toBe("yes");
    expect(response.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
  });

  it("streams a response body as it is produced", async () => {
    let send: ((chunk: string) => void) | undefined;
    let end: (() => void) | undefined;
    const listener = await listen(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              send = (chunk) => controller.enqueue(new TextEncoder().encode(chunk));
              end = () => controller.close();
            },
          }),
        ),
    );
    const response = await listener.request("/stream");
    const reader = response.body!.getReader();
    send!("first");
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("first");
    send!("second");
    end!();
    expect(new TextDecoder().decode((await reader.read()).value)).toBe("second");
    expect((await reader.read()).done).toBe(true);
  });

  it("aborts the request signal when the client disconnects", async () => {
    let aborted: Promise<void> | undefined;
    let received: (() => void) | undefined;
    const arrived = new Promise<void>((resolve) => (received = resolve));
    const listener = await listen((request) => {
      aborted = new Promise((resolve) => request.signal.addEventListener("abort", () => resolve()));
      received!();
      return new Promise<Response>(() => undefined);
    });
    const client = rawRequest(new URL("/wait", listener.url));
    client.on("error", () => undefined);
    client.end();
    await arrived;
    client.destroy();
    await expect(aborted).resolves.toBeUndefined();
  });

  it("gives a POST without a body a null body, as Bun does", async () => {
    const listener = await listen((request) => new Response(String(request.body === null)));
    const response = await listener.request("/empty", { method: "POST" });
    expect(await response.text()).toBe("true");
  });

  it("answers 500 when the application throws", async () => {
    const listener = await listen(() => {
      throw new Error("boom");
    });
    expect((await listener.request("/")).status).toBe(500);
  });

  it("closes once, after open requests finish", async () => {
    let finish: (() => void) | undefined;
    const listener = await listen(
      () => new Promise<Response>((resolve) => (finish = () => resolve(new Response("late")))),
    );
    const pending = listener.request("/slow");
    await expect.poll(() => finish).toBeDefined();
    const closing = listener.close();
    expect(listener.close()).toBe(closing);
    finish!();
    expect(await (await pending).text()).toBe("late");
    await expect(closing).resolves.toBeUndefined();
    // The workspace compiles with Bun's types, so the declared type is Bun's; narrow at run time.
    const server: object = listener.server;
    expect(server).toBeInstanceOf(Server);
    expect(server instanceof Server ? server.listening : undefined).toBe(false);
  });

  it("forces the close and fails past its deadline", async () => {
    const listener = await listen(() => new Promise<Response>(() => undefined), {
      closeTimeoutMs: 50,
    });
    const pending = listener.request("/never").catch((error: Error) => error);
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(listener.close()).rejects.toThrow("HTTP listener close exceeded 50ms");
    expect(await pending).toBeInstanceOf(Error);
  });

  it("rejects a negative close deadline before opening a socket", async () => {
    await expect(
      createTestHttpListener({ fetch: () => new Response() }, { closeTimeoutMs: -1 }),
    ).rejects.toThrow("closeTimeoutMs must be non-negative");
  });
});
