// Measures agent-state updates on two instances sharing one Redis (design D10 of
// promote-agent-adapters), with the harness of the realtime measurement.
//
//   bun integrations/packages/redis/tests/load/run-agent-state.mjs [--sweep name] [--duration ms]
//     [--runtime bun|node] [--prefill provider|direct] [--out file.json]
//
// It starts a throwaway redis:7-alpine container unless REDIS_URL is set, prints one line per
// level on stderr, a Markdown table on stdout, and writes the raw results to --out when given.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runLoad } from "./harness.mjs";

const WORKLOAD = fileURLToPath(new URL("./agent-state-workload.mjs", import.meta.url));

/** Levels by sweep: each sweep moves one dimension from a common base. */
export const SWEEPS = {
  rate: [10, 50, 100, 200, 400, 800, 1_600].map((rate) => level({ rate })),
  threads: [10, 100, 1_000, 10_000].map((threads) => level({ threads })),
  messages: [10, 100, 1_000].map((messages) => level({ messages })),
  runs: [1, 4, 16, 64, 100].map((runs) => level({ runs, threads: Math.max(10, runs) })),
  combined: [100, 200, 400, 600, 800].map((rate) =>
    level({ threads: 1_000, messages: 100, runs: 100, rate }),
  ),
};

const args = parseArgs(process.argv.slice(2));
const sweeps = args.sweep === undefined ? Object.keys(SWEEPS) : args.sweep.split(",");
const levels = sweeps.flatMap((sweep) =>
  SWEEPS[sweep].map((entry) => ({
    ...entry,
    name: `${sweep}-${entry.name}`,
    prefill: args.prefill ?? "provider",
  })),
);
const results = await runLoad({
  workload: WORKLOAD,
  levels,
  durationMs: Number(args.duration ?? 20_000),
  runtime: args.runtime,
});
if (args.out !== undefined) writeFileSync(args.out, `${JSON.stringify(results, null, 2)}\n`);
console.log(table(results));

/**
 * Builds a level from the base: 10 threads of 10 messages, 4 concurrent runs, 50 updates per
 * second over both instances.
 * @param overrides - Dimensions that differ. @returns The level.
 */
function level(overrides) {
  const entry = { threads: 10, messages: 10, runs: 4, rate: 50, ...overrides };
  entry.name = `t${entry.threads}-m${entry.messages}-c${entry.runs}-u${entry.rate}`;
  return entry;
}

/**
 * Formats the results as a Markdown table.
 * @param rows - Harness results. @returns The table.
 */
export function table(rows) {
  const header =
    "| Level | Threads | Messages per thread | Concurrent runs | Updates/s (target → achieved) | p50 ms | p95 ms | p99 ms | Failures | Redis memory | Load avg before → after |\n" +
    "| --- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --- |";
  const lines = rows.map((row) => {
    const { level } = row;
    const memory =
      row.redisUsedMemory === null ? "–" : `${(row.redisUsedMemory / 1_048_576).toFixed(1)} MB`;
    const failures = `${row.failures}/${row.operations} (${(row.failureRate * 100).toFixed(2)} %)`;
    return `| ${level.name} | ${level.threads} | ${level.messages} | ${level.runs} | ${level.rate} → ${row.achievedRate} | ${row.p50 ?? "–"} | ${row.p95 ?? "–"} | ${row.p99 ?? "–"} | ${failures} | ${memory} | ${row.loadBefore} → ${row.loadAfter} |`;
  });
  return [header, ...lines].join("\n");
}

/** Parses `--name value` pairs. @param list - Arguments. @returns The options. */
function parseArgs(list) {
  const options = {};
  for (let index = 0; index < list.length; index += 2)
    options[list[index].replace(/^--/u, "")] = list[index + 1];
  return options;
}
