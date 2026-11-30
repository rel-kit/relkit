// Measures realtime appends on two instances sharing one Redis (design D9).
//
//   bun integrations/packages/redis/tests/load/run-realtime.mjs [--sweep name] [--duration ms]
//     [--runtime bun|node] [--prefill appends] [--out file.json]
//
// It starts a throwaway redis:7-alpine container unless REDIS_URL is set, prints one line per
// level on stderr, a Markdown table on stdout, and writes the raw results to --out when given.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runLoad } from "./harness.mjs";

const WORKLOAD = fileURLToPath(new URL("./realtime-workload.mjs", import.meta.url));

/** Levels by sweep: each sweep moves one dimension from a common base. */
export const SWEEPS = {
  rate: [10, 50, 100, 200, 400].map((rate) => level({ rate })),
  retained: [10, 100, 1_000].map((retained) => level({ retained })),
  partitions: [10, 100, 1_000].map((partitions) => level({ partitions })),
  receipts: [0, 10_000, 50_000].map((receipts) => level({ keyed: true, receipts })),
  combined: [
    level({ partitions: 1_000, retained: 100, rate: 200, keyed: true, receipts: 100_000 }),
  ],
};

const args = parseArgs(process.argv.slice(2));
const sweeps =
  args.sweep === undefined ? ["rate", "retained", "partitions", "receipts"] : args.sweep.split(",");
const levels = sweeps
  .flatMap((sweep) => SWEEPS[sweep].map((entry) => ({ ...entry, name: `${sweep}-${entry.name}` })))
  .map((entry) => (args.prefill === undefined ? entry : { ...entry, prefill: args.prefill }));
const results = await runLoad({
  workload: WORKLOAD,
  levels,
  durationMs: Number(args.duration ?? 20_000),
  runtime: args.runtime,
});
if (args.out !== undefined) writeFileSync(args.out, `${JSON.stringify(results, null, 2)}\n`);
console.log(table(results));

/**
 * Builds a level from the base: 10 partitions, 10 retained events each, 50 appends per second.
 * @param overrides - Dimensions that differ. @returns The level.
 */
function level(overrides) {
  const entry = { partitions: 10, retained: 10, rate: 50, keyed: false, receipts: 0, ...overrides };
  entry.name = `p${entry.partitions}-r${entry.retained}-a${entry.rate}${entry.keyed ? `-k${entry.receipts}` : ""}`;
  return entry;
}

/**
 * Formats the results as a Markdown table.
 * @param rows - Harness results. @returns The table.
 */
export function table(rows) {
  const header =
    "| Level | Partitions | Retained events | Receipts | Appends/s (target → achieved) | p50 ms | p95 ms | p99 ms | Failures | Redis memory | Load avg before → after |\n" +
    "| --- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --- |";
  const lines = rows.map((row) => {
    const { level } = row;
    const memory =
      row.redisUsedMemory === null ? "–" : `${(row.redisUsedMemory / 1_048_576).toFixed(1)} MB`;
    const failures = `${row.failures}/${row.operations} (${(row.failureRate * 100).toFixed(2)} %)`;
    return `| ${level.name} | ${level.partitions} | ${level.partitions * level.retained} | ${level.receipts} | ${level.rate} → ${row.achievedRate} | ${row.p50} | ${row.p95} | ${row.p99} | ${failures} | ${memory} | ${row.loadBefore} → ${row.loadAfter} |`;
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
