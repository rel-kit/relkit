/**
 * Covers the reference container's limits and host-load rules: the `docker run` arguments,
 * the readback of each limit from the control group, the disk under the checkout, the load
 * above which a run may not start, and the other work during a run that makes it invalid.
 */
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cpusetSize,
  dockerLimitArguments,
  limitProblems,
  REFERENCE_LIMITS,
  wholeDisk,
} from "../dev-loop-benchmark/container-limits.js";
import { activityProblems, hostActivity } from "../dev-loop-benchmark/host-activity.js";
import { loadProblems } from "../dev-loop-benchmark/host-load.js";
import { ENFORCED, IDLE, QUIET } from "./dev-loop-container.fixture.js";

test("applies the approved limits, the disk limit only with a device", () => {
  expect(dockerLimitArguments(REFERENCE_LIMITS)).toEqual([
    "--cpus",
    "4",
    "--cpuset-cpus",
    "0-3",
    "--memory",
    "6442450944",
    "--memory-swap",
    "6442450944",
  ]);
  expect(dockerLimitArguments(REFERENCE_LIMITS, "/dev/sda").slice(8)).toEqual([
    "--device-read-bps",
    "/dev/sda:104857600",
    "--device-write-bps",
    "/dev/sda:104857600",
  ]);
  expect(cpusetSize("0-3")).toBe(4);
  expect(cpusetSize("0,2,4-5")).toBe(4);
});

test("a readback with every limit enforced has no problem", () => {
  expect(limitProblems(REFERENCE_LIMITS, ENFORCED)).toEqual([]);
});

test("names each limit the control group does not show as enforced", () => {
  const problems = (change: Partial<typeof ENFORCED>) =>
    limitProblems(REFERENCE_LIMITS, { ...ENFORCED, ...change }).join(" ");
  expect(problems({ cgroupV2: false })).toContain("no cgroup v2 hierarchy");
  expect(problems({ cpuMax: "max 100000" })).toContain("cpu.max is max 100000");
  expect(problems({ cpusetEffective: "0-7", onlineCpus: 8 })).toContain("can run on 8 CPUs");
  expect(problems({ memoryMax: "max" })).toContain("memory.max is max");
  // Docker Desktop's VM with 7.72 GiB: a limit above the kernel's memory is written but never binds.
  expect(problems({ kernelMemoryBytes: 6_000_000_000 })).toContain("cannot bind");
  expect(problems({ memorySwapMax: "max" })).toContain("memory.swap.max is max");
  expect(problems({ ioMax: [] })).toContain("io.max has no line for the checkout's disk 8:0");
  expect(problems({ ioMax: ["8:16 rbps=104857600 wbps=104857600"] })).toContain("no line");
  expect(problems({ ioMax: ["8:0 rbps=max wbps=104857600"] })).toContain('"8:0 rbps=max');
  expect(problems({ volumeDisk: undefined })).toContain("could not be found");
});

test("resolves a partition to the disk io.max limits", () => {
  const sysfs = mkdtempSync(join(tmpdir(), "relkit-sysfs-"));
  try {
    const disk = join(sysfs, "devices/vda");
    mkdirSync(join(disk, "vda1"), { recursive: true });
    writeFileSync(join(disk, "dev"), "254:0\n");
    writeFileSync(join(disk, "vda1/partition"), "1\n");
    mkdirSync(join(sysfs, "block"));
    symlinkSync(join(disk, "vda1"), join(sysfs, "block/254:1"));
    symlinkSync(disk, join(sysfs, "block/254:0"));
    expect(wholeDisk("254:1", join(sysfs, "block"))).toBe("254:0");
    expect(wholeDisk("254:0", join(sysfs, "block"))).toBe("254:0");
    expect(wholeDisk("9:9", join(sysfs, "block"))).toBeUndefined();
  } finally {
    rmSync(sysfs, { recursive: true, force: true });
  }
});

test("a run on a busy host or a busy container engine is invalid", () => {
  expect(loadProblems(QUIET)).toEqual([]);
  const busyHost = { ...QUIET, host: { ...QUIET.host, load1: 6.2, cpus: 10 } };
  expect(loadProblems(busyHost)[0]).toContain("host's 1-minute load was 6.20 on 10 CPUs");
  const busyEngine = { ...QUIET, engine: { ...QUIET.engine, load1: 2.5 } };
  expect(loadProblems(busyEngine)[0]).toContain("container engine's 1-minute load was 2.50");
});

test("other work during the run is what the machine used beyond the container", () => {
  const before = { atMs: 0, busyMs: 1_000_000, swapOutBytes: 5_000_000 };
  const after = { atMs: 200_000, busyMs: 1_000_000 + 1_100_000, swapOutBytes: 5_000_000 };
  const activity = hostActivity(before, after, 700, 10);
  expect(activity.hostCpuSeconds).toBe(1_100);
  expect(activity.otherCpus).toBe(2);
  expect(activity.swapOutBytes).toBe(0);
  expect(activityProblems(activity)).toEqual([]);
});

test("a run during which other work took CPUs or the host swapped is invalid", () => {
  const busy = { ...IDLE, machineCpus: 10, otherCpus: 3.4 };
  expect(activityProblems(busy)[0]).toContain(
    "other work used 3.40 CPUs on average during the run",
  );
  const swapped = { ...IDLE, swapOutBytes: 945 * 1_048_576 };
  expect(activityProblems(swapped)[0]).toContain("the host swapped out 945 MiB during the run");
  // The limit on a 4-CPU runner is 0.8 CPUs of other work.
  expect(activityProblems({ ...IDLE, otherCpus: 0.8 })).toEqual([]);
  expect(activityProblems({ ...IDLE, otherCpus: 0.81 })).toHaveLength(1);
});
