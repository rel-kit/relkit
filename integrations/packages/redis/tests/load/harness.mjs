// Two-instance load harness on one Redis (design D9 of measure-core-and-promote-realtime, D10 of
// promote-agent-adapters). It is store-neutral: a workload module decides what one operation is.
//
// A workload module exports:
//   prefill({ url, profile, level })            -> Promise<void>, run once before a level
//   open({ url, profile, level, instance })     -> Promise<{ operate(index), close() }>
// and a level is any JSON object with `name` and `rate` (operations per second, all instances).
//
// For each level the harness empties Redis, runs the prefill in its own process, then starts one
// process per instance. Each instance runs its share of the rate open-loop for `durationMs`: an
// operation starts at its scheduled time whatever the previous one did, and its time is measured
// from that scheduled time, so a store that falls behind shows it in the percentiles.
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { summarize } from "./stats.mjs";

export const REDIS_IMAGE =
  "redis:7.4.2-alpine@sha256:02419de7eddf55aa5bcf49efb74e88fa8d931b4d77c07eff8a6b2144472b6952";
const WORKER = fileURLToPath(new URL("./worker.mjs", import.meta.url));

/**
 * Starts a throwaway Redis container, or uses REDIS_URL when it is set.
 * @returns The URL and a stop function.
 */
export async function startRedis() {
  if (process.env.REDIS_URL !== undefined) return { url: process.env.REDIS_URL, stop: () => {} };
  const container = run("docker", [
    "run",
    "--detach",
    "--rm",
    "-p",
    "127.0.0.1::6379",
    REDIS_IMAGE,
  ]);
  const port = run("docker", ["port", container, "6379/tcp"]).split(":").at(-1);
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const ping = spawnSync("docker", ["exec", container, "redis-cli", "ping"], {
      encoding: "utf8",
    });
    if (ping.stdout.trim() === "PONG")
      return {
        url: `redis://127.0.0.1:${port}`,
        container,
        stop: () => spawnSync("docker", ["stop", container]),
      };
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Redis did not start");
}

/**
 * Runs every level and returns one result per level.
 * @param options - `workload` (module path), `levels`, `durationMs`, `instances`, `runtime`.
 * @returns Results with percentiles, failure rate, load averages and Redis memory.
 */
export async function runLoad({ workload, levels, durationMs = 20_000, instances = 2, runtime }) {
  const redis = await startRedis();
  const executable = runtime ?? (typeof process.versions.bun === "string" ? "bun" : "node");
  const results = [];
  try {
    for (const level of levels) {
      flush(redis);
      const profile = `load-${level.name}`;
      const base = { url: redis.url, profile, level, workload, durationMs, instances };
      const loadBefore = loadAverage();
      await worker(executable, { ...base, mode: "prefill" });
      const startAt = Date.now() + 1_000;
      const parts = await Promise.all(
        Array.from({ length: instances }, (_, instance) =>
          worker(executable, { ...base, mode: "measure", instance, startAt }),
        ),
      );
      const result = {
        level,
        runtime: executable,
        instances,
        durationMs,
        ...summarize(parts),
        redisUsedMemory: usedMemory(redis),
        loadBefore,
        loadAfter: loadAverage(),
      };
      results.push(result);
      console.error(
        `${level.name}: p50 ${result.p50} p95 ${result.p95} p99 ${result.p99} ms, failures ${result.failures}/${result.operations}, load ${result.loadAfter}`,
      );
    }
  } finally {
    redis.stop();
  }
  return results;
}

/**
 * Runs one worker process and returns its parsed JSON line.
 * @param executable - `bun` or `node`. @param task - Worker input.
 * @returns The worker's report.
 */
function worker(executable, task) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, [WORKER], { stdio: ["pipe", "pipe", "inherit"] });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`${task.mode} worker exited with ${code}`));
      // A parse error must reject, not throw here: a throw would skip stopping the container.
      try {
        resolve(JSON.parse(output.trim().split("\n").at(-1)));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(task));
  });
}

/** Empties the Redis the harness owns. @param redis - Started Redis. */
function flush(redis) {
  if (redis.container === undefined) return;
  run("docker", ["exec", redis.container, "redis-cli", "FLUSHALL"]);
}

/** Reads Redis' used memory in bytes. @param redis - Started Redis. @returns Bytes, or null. */
function usedMemory(redis) {
  if (redis.container === undefined) return null;
  const info = run("docker", ["exec", redis.container, "redis-cli", "INFO", "memory"]);
  const match = /used_memory:(\d+)/u.exec(info);
  return match === null ? null : Number(match[1]);
}

/** Reads the 1, 5 and 15 minute load averages. @returns The three values as text. */
export function loadAverage() {
  const text = run("uptime", []);
  return (/load averages?: (.*)$/u.exec(text)?.[1] ?? text).replaceAll(",", "").trim();
}

/**
 * Runs one command and returns its trimmed output.
 * @param executable - Program. @param args - Arguments. @returns Standard output.
 */
function run(executable, args) {
  const result = spawnSync(executable, [...args], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`${executable} ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}
