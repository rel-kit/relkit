/**
 * Measures the notifications worker beside the requests of an application (Labs): 1,000 pushes
 * through a provider that answers after 200 ms, on SQLite and, with `RELKIT_TEST_POSTGRES_URL`, on
 * Postgres. One built server answers 10 requests a second the whole time, half of which write, first
 * without pushes and then while it delivers. Build the packages first.
 *
 *   bun scripts/benchmark-push-delivery.ts
 */
import { cpus } from "node:os";
import { DIALECTS } from "../tests/integration/imported-service-dialects.ts";
import { PUSH_FILES } from "../tests/integration/notifications-push-app.ts";
import { eventually, startPushStub } from "../tests/integration/notifications-push-stub.ts";
import {
  notificationsServer,
  type NotificationsServer,
} from "../tests/integration/notifications-server-fixture.ts";

const PUSHES = 1_000;
const USERS_PER_SEND = 500;
const PROVIDER_MS = 200;
/** Well below what one process answers, or the queue of requests would be what is measured. */
const REQUEST_EVERY_MS = 100;
const BASELINE_MS = 15_000;

/** Sends requests at a fixed rate, however long each takes, and keeps how long that was. */
function startRequests(server: NotificationsServer) {
  const took: number[] = [];
  const running: Promise<void>[] = [];
  let failed = 0;
  let count = 0;
  const timer = setInterval(() => {
    const [method, path, body] =
      (count += 1) % 2 === 0 ? (["GET", "/summary"] as const) : (["POST", "/seen", {}] as const);
    const started = performance.now();
    running.push(
      server.request("reader", method, path, body).then(
        ({ status }) => {
          took.push(performance.now() - started);
          if (status !== 200) failed += 1;
        },
        () => {
          failed += 1;
        },
      ),
    );
  }, REQUEST_EVERY_MS);
  return async () => {
    clearInterval(timer);
    await Promise.all(running);
    const sorted = took.sort((left, right) => left - right);
    const at = (share: number) =>
      Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!.toFixed(1));
    return { requests: sorted.length, failed, p50: at(0.5), p95: at(0.95), p99: at(0.99) };
  };
}

const results: object[] = [];
for (const dialect of DIALECTS) {
  const stub = startPushStub();
  const server = await notificationsServer(dialect, { files: PUSH_FILES, env: stub.env });
  try {
    const send = async (prefix: string, count: number) => {
      const to = Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
      const { status } = await server.request("ada", "POST", "/place", { name: "herald", to });
      if (status !== 200) throw new Error(server.output().slice(-2_000));
    };
    let open = 0;
    let most = 0;
    stub.answerWith(async () => {
      most = Math.max(most, (open += 1));
      await Bun.sleep(PROVIDER_MS);
      open -= 1;
      return { status: "accepted" };
    });

    const baseline = startRequests(server);
    await Bun.sleep(BASELINE_MS);
    const without = await baseline();

    const beside = startRequests(server);
    const started = performance.now();
    for (let sent = 0; sent < PUSHES; sent += USERS_PER_SEND)
      await send(`u${sent}`, USERS_PER_SEND);
    const stored = performance.now();
    await eventually(
      () => stub.calls.length,
      (calls) => calls >= PUSHES,
      300,
    );
    const [row] = await eventually(
      () => server.query("select count(*) as n from alerts_deliveries where state = 'sent'"),
      ([found]) => Number(found!["n"]) === PUSHES,
      30,
    );
    const seconds = (performance.now() - started) / 1_000;
    results.push({
      database: dialect.name,
      sent: Number(row!["n"]),
      calls: stub.calls.length,
      callsAtOnce: most,
      storedInMs: Math.round(stored - started),
      seconds: Number(seconds.toFixed(1)),
      pushesPerSecond: Number((PUSHES / seconds).toFixed(1)),
      requestsWithout: without,
      requestsBeside: await beside(),
    });
  } finally {
    await server.stop();
    stub.stop();
  }
}
const least = (PUSHES / 10) * (PROVIDER_MS / 1_000);
console.log(
  JSON.stringify(
    { cpu: cpus()[0]?.model, cores: cpus().length, leastSeconds: least, results },
    null,
    2,
  ),
);
process.exit(0);
