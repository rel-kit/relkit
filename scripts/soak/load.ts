/**
 * The traffic of a soak run: requests at a fixed rate that read and write, requests whose client
 * leaves before the answer, and realtime subscribers that open and close. It can be paused for an
 * idle stretch and counts what happened since it was last asked.
 */
import type { NotificationsServer } from "../../tests/integration/notifications-server-fixture.ts";

/** How much traffic a run sends. */
export interface LoadOptions {
  readonly requestsPerSecond: number;
  /** Requests a second that are abandoned while the server works on them. */
  readonly abandonedPerSecond: number;
  /** Milliseconds between subscribers, each open for half of it; null where realtime is off. */
  readonly subscriberEveryMs: number | null;
}

/** The requests since the last count. */
export interface Counted {
  readonly ok: number;
  readonly failed: number;
  readonly p95Ms: number | null;
}

/** Running traffic. */
export interface Load {
  readonly pause: () => void;
  readonly resume: () => void;
  /** What happened since the last call, which starts a new count. */
  readonly take: () => Counted;
  /** Stops the traffic and waits for what is under way. */
  readonly stop: () => Promise<void>;
}

/** Long enough for the server to have started on the request, short enough to leave before it answers. */
const LEAVE_AFTER_MS = 2;
const USER = "reader";

/**
 * Starts the traffic on a server.
 * @param server - The server.
 * @param options - How much of each kind.
 * @returns The running traffic.
 */
export function startLoad(server: NotificationsServer, options: LoadOptions): Load {
  let paused = false;
  let ok = 0;
  let failed = 0;
  let took: number[] = [];
  let sent = 0;
  const under = new Set<Promise<void>>();
  const track = (work: Promise<void>) => {
    under.add(work);
    void work.finally(() => under.delete(work));
  };

  const request = () => {
    if (paused) return;
    const [method, path, body] =
      (sent += 1) % 2 === 0 ? (["GET", "/summary"] as const) : (["POST", "/seen", {}] as const);
    const started = performance.now();
    track(
      server.request(USER, method, path, body).then(
        ({ status }) => {
          took.push(performance.now() - started);
          if (status === 200) ok += 1;
          else failed += 1;
        },
        () => {
          failed += 1;
        },
      ),
    );
  };

  const abandon = () => {
    if (paused) return;
    const left = new AbortController();
    setTimeout(() => left.abort(), LEAVE_AFTER_MS);
    // What a request that was left answers says nothing, so its outcome is not counted.
    track(
      fetch(`${server.origin}/seen`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: server.origin,
          cookie: `user=${USER}`,
        },
        body: "{}",
        signal: left.signal,
      }).then(
        (response) => response.body?.cancel(),
        () => undefined,
      ),
    );
  };

  const subscribe = (everyMs: number) => {
    if (paused) return;
    track(
      server.subscribe(USER, "alerts.inbox", { userId: USER }).then(
        async (subscriber) => {
          await Bun.sleep(everyMs / 2);
          subscriber.close();
          ok += 1;
        },
        () => {
          failed += 1;
        },
      ),
    );
  };

  const timers = [
    setInterval(request, 1_000 / options.requestsPerSecond),
    setInterval(abandon, 1_000 / options.abandonedPerSecond),
  ];
  const everyMs = options.subscriberEveryMs;
  if (everyMs !== null) timers.push(setInterval(() => subscribe(everyMs), everyMs));
  return {
    pause: () => void (paused = true),
    resume: () => void (paused = false),
    take: () => {
      const sorted = took.sort((left, right) => left - right);
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      const counted = { ok, failed, p95Ms: p95 === undefined ? null : Number(p95.toFixed(1)) };
      ok = 0;
      failed = 0;
      took = [];
      return counted;
    },
    stop: async () => {
      timers.forEach((timer) => clearInterval(timer));
      paused = true;
      await Promise.allSettled([...under]);
    },
  };
}
