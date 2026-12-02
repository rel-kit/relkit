/**
 * The host-load rule of the reference container. A fixed CPU share on a busy host is still
 * slower, so before each run the 1-minute load average is read on the machine and on the
 * kernel that runs the containers (Docker's VM on macOS, the machine itself on Linux), each
 * divided by its CPUs. A run waits for both to fall to the stated value and is invalid when
 * one is still above it when the wait ends.
 */
import { cpus, loadavg } from "node:os";
import type { HostLoad, LoadSample } from "./container.types.js";

/** Highest 1-minute load average per CPU at which a run may start. */
export const MAX_LOAD_PER_CPU = 0.5;

/**
 * Lists why a load sample makes a run invalid.
 * @param load - Load before the run.
 * @param limit - Highest 1-minute load per CPU.
 * @returns One sentence per side that is above the limit.
 */
export function loadProblems(load: HostLoad, limit = MAX_LOAD_PER_CPU): string[] {
  const sides = [
    ["host", load.host],
    ["container engine", load.engine],
  ] as const;
  return sides.flatMap(([name, sample]) =>
    sample.load1 / sample.cpus > limit
      ? [
          `Load: the ${name}'s 1-minute load was ${sample.load1.toFixed(2)} on ${sample.cpus} CPUs before the run, above ${limit} per CPU (${(limit * sample.cpus).toFixed(2)}).`,
        ]
      : [],
  );
}

/**
 * Parses `/proc/loadavg` and the CPU count printed after it.
 * @param text - `<load1> <load5> <load15> <runnable>/<total> <pid>` and a line with the CPUs.
 * @returns The load sample.
 */
export function parseLoadavg(text: string): LoadSample {
  const [first = "", second = ""] = text.trim().split("\n");
  const [load1, load5, load15] = first.split(" ").map(Number);
  return { load1: load1 ?? NaN, load5: load5 ?? NaN, load15: load15 ?? NaN, cpus: Number(second) };
}

/**
 * Reads the machine's load average.
 * @returns Load sample of the machine running this script.
 */
export function machineLoad(): LoadSample {
  const [load1 = NaN, load5 = NaN, load15 = NaN] = loadavg();
  return { load1, load5, load15, cpus: cpus().length };
}

/**
 * Samples both loads, waiting until both are at or below the limit or the wait ends.
 * @param engineLoad - Reads the container engine's load.
 * @param waitMs - Longest wait for a quiet host.
 * @param log - Progress output.
 * @returns The last sample, judged by the caller.
 */
export async function quietLoad(
  engineLoad: () => LoadSample,
  waitMs: number,
  log: (line: string) => void,
): Promise<HostLoad> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const load: HostLoad = {
      at: new Date().toISOString(),
      host: machineLoad(),
      engine: engineLoad(),
    };
    const problems = loadProblems(load);
    if (problems.length === 0 || Date.now() >= deadline) return load;
    log(`Waiting for a quiet host: ${problems.join(" ")}`);
    await Bun.sleep(15_000);
  }
}
