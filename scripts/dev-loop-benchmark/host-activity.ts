/**
 * What the host did while a run measured. A quiet start is not enough: a job that starts
 * during the run takes CPUs and memory from the container (on macOS, Docker's VM is then
 * scheduled on fewer and slower cores, and its memory is swapped out). So the machine's busy
 * CPU time and swap-outs are read before and after the run, and the container's own CPU
 * time, read from its control group, is subtracted; what is left was used by other work.
 */
import { cpus } from "node:os";
import type { HostActivity } from "./container.types.js";

/**
 * Highest average CPU use by other work during a run, per CPU of the machine. Calibrated on
 * quiet and disturbed runs (meet-1-0-criteria evidence/report.md, 2.2).
 */
export const MAX_OTHER_CPU_PER_CPU = 0.2;

/** Most the machine may swap out during a run, in bytes. */
export const MAX_SWAP_OUT_BYTES = 256 * 1_048_576;

/** Counters read before and after a run. */
export interface HostCounters {
  readonly atMs: number;
  /** Busy CPU time of every CPU of the machine, in milliseconds. */
  readonly busyMs: number;
  /** Bytes the machine has swapped out since it started. */
  readonly swapOutBytes: number;
}

/**
 * Reads the machine's counters.
 * @returns Wall time, busy CPU time and swap-outs.
 */
export function hostCounters(): HostCounters {
  const busyMs = cpus().reduce(
    (sum, cpu) => sum + cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq,
    0,
  );
  return { atMs: Date.now(), busyMs, swapOutBytes: swapOutBytes() };
}

/**
 * Reads swap-outs since boot: `vm_stat` on macOS, `/proc/vmstat` on Linux.
 * @returns Bytes swapped out.
 */
function swapOutBytes(): number {
  if (process.platform === "darwin") {
    const text = Bun.spawnSync(["vm_stat"]).stdout.toString();
    const page = Number(text.match(/page size of (\d+) bytes/u)?.[1] ?? 16_384);
    return Number(text.match(/^Swapouts:\s+(\d+)/mu)?.[1] ?? 0) * page;
  }
  const text = Bun.spawnSync(["cat", "/proc/vmstat"]).stdout.toString();
  const page = Number(Bun.spawnSync(["getconf", "PAGESIZE"]).stdout.toString().trim() || 4_096);
  return Number(text.match(/^pswpout (\d+)/mu)?.[1] ?? 0) * page;
}

/**
 * Computes what other work used during a run.
 * @param before - Counters before the container started.
 * @param after - Counters after it exited.
 * @param containerCpuSeconds - CPU time the container's control group used.
 * @param machineCpus - CPUs of the machine.
 * @returns The run's host activity.
 */
export function hostActivity(
  before: HostCounters,
  after: HostCounters,
  containerCpuSeconds: number,
  machineCpus = cpus().length,
): HostActivity {
  const wallSeconds = (after.atMs - before.atMs) / 1_000;
  const hostCpuSeconds = (after.busyMs - before.busyMs) / 1_000;
  const otherCpus = Math.max(0, hostCpuSeconds - containerCpuSeconds) / wallSeconds;
  return {
    wallSeconds,
    machineCpus,
    hostCpuSeconds,
    containerCpuSeconds,
    otherCpus,
    swapOutBytes: Math.max(0, after.swapOutBytes - before.swapOutBytes),
  };
}

/**
 * Lists why the host was too busy during a run.
 * @param activity - The run's host activity.
 * @returns One sentence per limit exceeded.
 */
export function activityProblems(activity: HostActivity): string[] {
  const problems: string[] = [];
  const limit = MAX_OTHER_CPU_PER_CPU * activity.machineCpus;
  if (activity.otherCpus > limit)
    problems.push(
      `Load: other work used ${activity.otherCpus.toFixed(2)} CPUs on average during the run, above ${MAX_OTHER_CPU_PER_CPU} per CPU (${limit.toFixed(2)} of ${activity.machineCpus}).`,
    );
  if (activity.swapOutBytes > MAX_SWAP_OUT_BYTES)
    problems.push(
      `Memory: the host swapped out ${(activity.swapOutBytes / 1_048_576).toFixed(0)} MiB during the run, above ${MAX_SWAP_OUT_BYTES / 1_048_576} MiB.`,
    );
  return problems;
}
