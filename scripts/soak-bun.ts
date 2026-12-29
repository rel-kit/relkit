/**
 * Soaks a built RelKit server on Bun: steady requests that read and write, clients that leave
 * mid-request and realtime subscribers, for hours, with idle pauses between. It samples the
 * server's memory, open files and database connections, and fails when they keep growing, when
 * requests fail, when the server stops, or when it does not answer after a pause. On Postgres each
 * pause also closes the server's database connections, as an idle timeout of a proxy does. The
 * subscribers need Redis, so they run only with REDIS_URL. Build the packages first.
 *
 *   bun scripts/soak-bun.ts --minutes 180 --database postgres --output report.json
 */
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { DIALECTS } from "../tests/integration/imported-service-dialects.ts";
import { LIVE_FILES } from "../tests/integration/notifications-live-config.ts";
import { notificationsServer } from "../tests/integration/notifications-server-fixture.ts";
import { startLoad } from "./soak/load.ts";
import { measure } from "./soak/measure.ts";
import { DEFAULT_LIMITS, markdownOf, verdictOf, type Sample, type Wake } from "./soak/verdict.ts";

const { values } = parseArgs({
  options: {
    minutes: { type: "string", default: "180" },
    database: { type: "string", default: "sqlite" },
    /** Seconds of load between two idle pauses. */
    "load-seconds": { type: "string", default: "840" },
    "idle-seconds": { type: "string", default: "60" },
    "sample-seconds": { type: "string", default: "10" },
    output: { type: "string" },
  },
});
const totalSeconds = Number(values.minutes) * 60;
const loadSeconds = Number(values["load-seconds"]);
const idleSeconds = Number(values["idle-seconds"]);
const sampleSeconds = Number(values["sample-seconds"]);
/** Long enough for the first requests to compile and fill the caches. */
const warmUpSeconds = Math.max(20, totalSeconds * 0.05);
/** How long the server may take to answer again after a pause. */
const WAKE_WITHIN_MS = 10_000;

const dialect = DIALECTS.find(({ name }) => name === values.database);
if (dialect === undefined)
  throw new Error(
    `No ${values.database} database to run on; Postgres needs RELKIT_TEST_POSTGRES_URL.`,
  );

const OTHERS =
  "from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()";
const redis = process.env.REDIS_URL;
const server = await notificationsServer(
  dialect,
  redis === undefined ? {} : { files: LIVE_FILES, env: { REDIS_URL: redis } },
);
const pid = server.pid;
if (pid === undefined) throw new Error("The server has no process to measure.");

const connections = async () =>
  dialect.name === "postgres"
    ? Number((await server.query(`select count(*) as n ${OTHERS}`))[0]?.["n"])
    : null;

const samples: Sample[] = [];
const wakes: Wake[] = [];
let stopped: string | undefined;
const began = performance.now();
const elapsed = () => Math.round((performance.now() - began) / 1_000);
const load = startLoad(server, {
  requestsPerSecond: 10,
  abandonedPerSecond: 10,
  subscriberEveryMs: redis === undefined ? null : 5_000,
});

/** Samples until the stretch is over; false once the server is gone. */
async function stretch(phase: Sample["phase"], seconds: number): Promise<boolean> {
  const until = performance.now() + seconds * 1_000;
  while (performance.now() < until) {
    await Bun.sleep(Math.min(sampleSeconds * 1_000, Math.max(0, until - performance.now())));
    const reading = await measure(pid!);
    if (!reading.alive) {
      stopped = server.output().slice(-2_000);
      return false;
    }
    const sample = {
      atSeconds: elapsed(),
      phase,
      rssMb: reading.rssMb,
      fds: reading.fds,
      connections: await connections(),
      ...load.take(),
    };
    samples.push(sample);
    console.log(JSON.stringify(sample));
  }
  return true;
}

/** An idle stretch, then the wait for the first answer after it. */
async function pause(): Promise<boolean> {
  load.pause();
  // What was under way when the pause began is not a request of the idle stretch.
  await Bun.sleep(1_000);
  load.take();
  if (dialect!.name === "postgres")
    await server.query(`select pg_terminate_backend(pid) ${OTHERS}`);
  if (!(await stretch("idle", idleSeconds))) return false;
  const woke = performance.now();
  let recoveredInMs: number | null = null;
  while (recoveredInMs === null && performance.now() - woke < WAKE_WITHIN_MS) {
    const status = await server.request("reader", "GET", "/summary").then(
      (answer) => answer.status,
      () => 0,
    );
    if (status === 200) recoveredInMs = Math.round(performance.now() - woke);
    else await Bun.sleep(250);
  }
  wakes.push({ atSeconds: elapsed(), recoveredInMs });
  console.log(JSON.stringify(wakes.at(-1)));
  load.resume();
  return true;
}

try {
  let running = await stretch("warm-up", warmUpSeconds);
  while (running && elapsed() < totalSeconds) {
    const left = totalSeconds - elapsed();
    running = await stretch("load", Math.min(loadSeconds, left));
    // The run ends on load, for its last samples are what the start is compared with.
    if (running && totalSeconds - elapsed() > idleSeconds + loadSeconds / 2)
      running = await pause();
  }
} finally {
  await load.stop();
  await server.stop().catch(() => undefined);
}

const verdict = verdictOf({
  samples,
  wakes,
  limits: DEFAULT_LIMITS,
  ...(stopped === undefined ? {} : { stopped }),
});
const title = `Bun ${Bun.version} soak on ${dialect.name}${redis === undefined ? ", without realtime" : ""}, ${values.minutes} minutes`;
const markdown = markdownOf(title, verdict, samples);
console.log(markdown);
if (process.env.GITHUB_STEP_SUMMARY !== undefined)
  await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
if (values.output !== undefined) {
  await mkdir(dirname(values.output), { recursive: true });
  const report = {
    protocol: "relkit.soak-result",
    bun: Bun.version,
    platform: `${process.platform}-${process.arch}`,
    database: dialect.name,
    minutes: Number(values.minutes),
    limits: DEFAULT_LIMITS,
    verdict,
    wakes,
    samples,
  };
  await writeFile(values.output, JSON.stringify(report, null, 2));
  await writeFile(values.output.replace(/\.json$/, ".md"), markdown);
}
process.exit(verdict.passed ? 0 : 1);
