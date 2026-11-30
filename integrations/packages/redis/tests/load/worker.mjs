// One process of the load harness: reads its task as JSON on stdin and prints one JSON line.
// "prefill" runs the workload's prefill; "measure" runs this instance's share of the rate.
import { pathToFileURL } from "node:url";

const OPERATION_TIMEOUT_MS = 10_000;
// Bounds memory when a store falls behind: with layout version 2 (one JSON value per profile)
// every operation in flight held copies of that value. An operation refused here is a failure.
const MAX_IN_FLIGHT = 16;

const task = JSON.parse(await readStdin());
const workload = await import(pathToFileURL(task.workload).href);
const context = { url: task.url, profile: task.profile, level: task.level };

if (task.mode === "prefill") await workload.prefill(context);
const report = task.mode === "prefill" ? { prefilled: true } : await measure();
// Exit once the line is flushed: Node drops piped output still buffered at `process.exit`.
process.stdout.write(`${JSON.stringify(report)}\n`, () => process.exit(0));

/**
 * Runs operations open-loop at this instance's share of the rate.
 * @returns Latencies in milliseconds from each operation's scheduled time, and failures.
 */
async function measure() {
  const session = await workload.open({ ...context, instance: task.instance });
  const rate = task.level.rate / task.instances;
  const total = Math.max(1, Math.round((rate * task.durationMs) / 1_000));
  const latencies = [];
  const errors = {};
  let failures = 0;
  let inFlight = 0;
  const pending = [];
  await sleep(Math.max(0, task.startAt - Date.now()));
  const start = performance.now();
  for (let index = 0; index < total; index += 1) {
    const scheduled = start + (index * 1_000) / rate;
    await sleep(Math.max(0, scheduled - performance.now()));
    if (inFlight >= MAX_IN_FLIGHT) {
      failures += 1;
      errors["in-flight limit"] = (errors["in-flight limit"] ?? 0) + 1;
      continue;
    }
    inFlight += 1;
    const operation = withTimeout(session.operate(index * task.instances + task.instance))
      .then(() => latencies.push(performance.now() - scheduled))
      .catch((error) => {
        failures += 1;
        const message = String(error?.code ?? error?.message ?? error).slice(0, 80);
        errors[message] = (errors[message] ?? 0) + 1;
      })
      .finally(() => (inFlight -= 1));
    pending.push(operation);
  }
  await Promise.all(pending);
  const elapsedMs = performance.now() - start;
  await session.close();
  return { operations: total, latencies, failures, errors, elapsedMs };
}

/**
 * Fails an operation that takes longer than the harness allows.
 * @param promise - The operation. @returns The operation's result.
 */
function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("harness timeout")), OPERATION_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Waits. @param milliseconds - Delay. @returns After the delay. */
function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Reads all of stdin. @returns The text. */
async function readStdin() {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return text;
}
