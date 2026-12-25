/**
 * Serves one route per kind of answer body through the Bun adapter's source, for
 * `bun-answer-body.test.ts`. `/state` tells what the sources saw, and `/release` lets the waiting
 * ones go on.
 */
import { instrumentHttpRequest } from "../../../src/runtime-hono/http-span.js";
import { bunRuntime, safeAnswer } from "../../../src/runtime/bun/index.js";

const state = { cancelled: 0, pulls: 0, lifecycle: [] as string[] };
let release = () => {};
const released = new Promise<void>((resolve) => (release = resolve));
const text = (value: string) => new TextEncoder().encode(value);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A body whose `pull` is asynchronous, as RelKit's own are: each step gives a chunk or ends it. */
function streamed(...steps: (() => Uint8Array | Promise<Uint8Array>)[]) {
  let index = 0;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      state.pulls += 1;
      const step = steps[index++];
      if (step === undefined) return controller.close();
      controller.enqueue(await step());
    },
    cancel: () => void (state.cancelled += 1),
  });
}

const never = () => new Promise<never>(() => {});
const fail = () => Promise.reject(new Error("the source failed"));
const waiting = async () => {
  await released;
  return text("data: second\n\n");
};

const answers: Record<string, (request: Request) => Response | Promise<Response>> = {
  "/small": () => {
    const headers = new Headers({ "x-kept": "yes" });
    headers.append("set-cookie", "a=1");
    headers.append("set-cookie", "b=2");
    return new Response(
      streamed(() => text("ok")),
      { status: 201, statusText: "Made", headers },
    );
  },
  "/length": () =>
    new Response(
      streamed(() => text("ok")),
      { headers: { "content-length": "2" } },
    ),
  "/null": () => new Response(null, { status: 204 }),
  "/ended": () => new Response(streamed()),
  "/large": () =>
    new Response(
      streamed(...Array.from({ length: 8 }, (_, n) => () => new Uint8Array(30_000).fill(97 + n))),
    ),
  "/events": () => new Response(streamed(() => text("data: first\n\n"), waiting)),
  "/fails-first": () => new Response(streamed(fail)),
  "/fails-later": () =>
    new Response(
      streamed(
        () => text("ok"),
        async () => (await wait(20), fail()),
      ),
    ),
  "/open": () => new Response(streamed(() => text("ok"), never)),
  "/late": async () => (await wait(100), new Response(streamed(never))),
  "/plain": () => new Response("ok"),
  "/gzip": () =>
    new Response(
      streamed(() => text("squeezed")).pipeThrough(new CompressionStream("gzip") as never),
      { headers: { "content-encoding": "gzip" } },
    ),
  "/file": () => new Response(Bun.file(import.meta.path)),
  "/range": () =>
    new Response(Bun.file(import.meta.path).slice(0, 3), {
      status: 206,
      headers: { "content-range": "bytes 0-2/*" },
    }),
  // Every answer below is written 40 ms after its request, when the client is leaving.
  "/cut-ready": async () => (await wait(40), new Response(streamed(() => text("{}")))),
  "/cut-turn": async () => (await wait(40), new Response(streamed(() => afterTurns(1)))),
  "/cut-turns": async () => (await wait(40), new Response(streamed(() => afterTurns(3)))),
  "/cut-live": live,
};

/** Gives a small chunk after some event-loop turns, as a compressed or proxied body does. */
async function afterTurns(turns: number) {
  for (let turn = 0; turn < turns; turn += 1) await new Promise((resolve) => setImmediate(resolve));
  return text("{}");
}

/** Stands for the service, such as Redis, that a live channel has a connection to. */
const broker = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data: () => undefined } });

/** A live channel: when its client leaves it closes its own connection and gives a last event. */
async function live({ signal }: Request) {
  const connection = await Bun.connect({
    hostname: "127.0.0.1",
    port: broker.port,
    socket: { data: () => undefined, close: () => undefined },
  });
  const left = new Promise<void>((resolve) =>
    signal.addEventListener("abort", () => (resolve(), connection.terminate()), { once: true }),
  );
  return new Response(
    streamed(
      () => text("data: first\n\n"),
      async () => (await left, text("event: done\n\n")),
    ),
  );
}

/** Tells how much of a long ready body is read before Bun asks for it, and by one more read. */
async function readAhead(request: Request) {
  const before = state.pulls;
  const source = streamed(...Array.from({ length: 100 }, () => () => new Uint8Array(30_000)));
  const answer = await safeAnswer(request, new Response(source));
  await wait(20);
  const ahead = state.pulls - before;
  await answer.body?.cancel();
  return Response.json({ ahead });
}

const lifecycle = (event: { type: string }) => void state.lifecycle.push(event.type);
const server = await bunRuntime.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === "/state") return Response.json(state);
    if (pathname === "/release") release();
    if (pathname === "/ahead") return readAhead(request);
    const answer = answers[pathname];
    if (answer === undefined) return new Response("ok");
    if (!pathname.startsWith("/open")) return answer(request);
    const hooks = {
      onStart: lifecycle,
      onCancel: lifecycle,
      onComplete: lifecycle,
      onError: lifecycle,
    };
    return instrumentHttpRequest(request, { lifecycle: hooks }, answer);
  },
});
process.send?.({ port: server.port });
