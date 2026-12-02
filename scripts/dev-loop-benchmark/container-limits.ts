/**
 * The reference container's limits (design.md, open question 1): 4 CPUs pinned to cores
 * 0-3, 6 GiB of memory with no swap, and 100 MB/s of reads and writes on the device that
 * holds the benchmark's volume. Turns them into `docker run` arguments, reads them back
 * from inside the measuring container, and lists every limit the control group does not
 * show as enforced. A limit that is written but cannot bind, such as memory above the
 * kernel's own memory, counts as not enforced.
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ContainerLimits, LimitReadback } from "./container.types.js";

/** The approved limits. */
export const REFERENCE_LIMITS: ContainerLimits = Object.freeze({
  cpus: 4,
  cpuset: "0-3",
  memoryBytes: 6 * 1_073_741_824,
  diskBytesPerSecond: 100 * 1_048_576,
});

/** `cpu.max` period Docker writes for `--cpus`. */
const CPU_PERIOD = 100_000;

/**
 * Builds the `docker run` arguments that apply the limits.
 * @param limits - Limits to apply.
 * @param device - Block device that holds Docker's data, as the daemon names it; without
 *   it the disk is not limited, which only preparing the volume does.
 * @returns Arguments for `docker run`.
 */
export function dockerLimitArguments(limits: ContainerLimits, device?: string): string[] {
  const cpuAndMemory = [
    "--cpus",
    String(limits.cpus),
    "--cpuset-cpus",
    limits.cpuset,
    "--memory",
    String(limits.memoryBytes),
    "--memory-swap",
    String(limits.memoryBytes),
  ];
  if (device === undefined) return cpuAndMemory;
  const rate = `${device}:${limits.diskBytesPerSecond}`;
  return [...cpuAndMemory, "--device-read-bps", rate, "--device-write-bps", rate];
}

/**
 * Counts the CPUs of a cpuset list.
 * @param cpuset - List such as `0-3` or `0,2,4-5`.
 * @returns Number of CPUs named.
 */
export function cpusetSize(cpuset: string): number {
  return cpuset
    .split(",")
    .filter((part) => part.trim() !== "")
    .reduce((count, part) => {
      const [first, last] = part.split("-").map(Number);
      return count + (last === undefined ? 1 : last - (first ?? last) + 1);
    }, 0);
}

/**
 * Lists the limits the readback does not show as enforced.
 * @param limits - Limits the container was started with.
 * @param readback - What the container read from its control group.
 * @returns One sentence per limit that was not enforced; empty when all were.
 */
export function limitProblems(limits: ContainerLimits, readback: LimitReadback): string[] {
  if (!readback.cgroupV2)
    return ["The container has no cgroup v2 hierarchy, so no limit could be read back."];
  const problems: string[] = [];
  const cpuMax = `${limits.cpus * CPU_PERIOD} ${CPU_PERIOD}`;
  if (readback.cpuMax !== cpuMax)
    problems.push(`CPU: cpu.max is ${readback.cpuMax ?? "absent"}, not ${cpuMax}.`);
  if (readback.cpusetEffective !== limits.cpuset)
    problems.push(
      `CPU: cpuset.cpus.effective is ${readback.cpusetEffective ?? "absent"}, not ${limits.cpuset}.`,
    );
  if (readback.onlineCpus !== cpusetSize(limits.cpuset))
    problems.push(
      `CPU: the container can run on ${readback.onlineCpus} CPUs, not ${cpusetSize(limits.cpuset)}.`,
    );
  if (readback.memoryMax !== String(limits.memoryBytes))
    problems.push(
      `Memory: memory.max is ${readback.memoryMax ?? "absent"}, not ${limits.memoryBytes}.`,
    );
  else if (readback.kernelMemoryBytes <= limits.memoryBytes)
    problems.push(
      `Memory: the limit of ${limits.memoryBytes} bytes cannot bind, because the kernel has only ${readback.kernelMemoryBytes} bytes.`,
    );
  if (readback.memorySwapMax !== "0")
    problems.push(`Memory: memory.swap.max is ${readback.memorySwapMax ?? "absent"}, not 0.`);
  problems.push(...diskProblems(limits, readback));
  return problems;
}

/**
 * Checks that `io.max` limits the disk under the benchmark's checkout.
 * @param limits - Limits the container was started with.
 * @param readback - Readback with `io.max` and the checkout's disk.
 * @returns Problems with the disk limit.
 */
function diskProblems(limits: ContainerLimits, readback: LimitReadback): string[] {
  if (readback.volumeDisk === undefined)
    return ["Disk: the disk that holds the benchmark's checkout could not be found."];
  const rate = String(limits.diskBytesPerSecond);
  const line = readback.ioMax.find((entry) => entry.split(" ")[0] === readback.volumeDisk);
  const fields = new Map(
    (line ?? "")
      .split(" ")
      .slice(1)
      .map((field) => field.split("=") as [string, string]),
  );
  if (fields.get("rbps") === rate && fields.get("wbps") === rate) return [];
  return [
    `Disk: io.max has ${line === undefined ? "no line" : `"${line}"`} for the checkout's disk ${readback.volumeDisk}, not rbps=${rate} wbps=${rate}.`,
  ];
}

/**
 * Reads the limits back inside the measuring container.
 * @param checkout - Directory on the benchmark's volume.
 * @param cgroup - Mount point of the container's cgroup v2 hierarchy.
 * @returns The control group's limits, the kernel's memory and the checkout's disk.
 */
export function readLimitReadback(checkout: string, cgroup = "/sys/fs/cgroup"): LimitReadback {
  const read = (file: string): string | undefined => {
    const path = join(cgroup, file);
    return existsSync(path) ? readFileSync(path, "utf8").trim() : undefined;
  };
  const meminfo = readFileSync("/proc/meminfo", "utf8").match(/^MemTotal:\s+(\d+) kB/mu);
  const nproc = Bun.spawnSync(["nproc"]).stdout.toString().trim();
  const volumeDevice = mountDevice(checkout);
  return {
    cgroupV2: existsSync(join(cgroup, "cgroup.controllers")),
    cpuMax: read("cpu.max"),
    cpusetEffective: read("cpuset.cpus.effective"),
    onlineCpus: Number(nproc),
    memoryMax: read("memory.max"),
    memorySwapMax: read("memory.swap.max"),
    kernelMemoryBytes: Number(meminfo?.[1] ?? 0) * 1_024,
    ioMax: (read("io.max") ?? "").split("\n").filter((line) => line !== ""),
    volumeDevice,
    volumeDisk: volumeDevice === undefined ? undefined : wholeDisk(volumeDevice),
    cpuUsageSeconds: Number(read("cpu.stat")?.match(/^usage_usec (\d+)/mu)?.[1] ?? NaN) / 1e6,
  };
}

/**
 * Finds the device of the mount that holds a path, from `/proc/self/mountinfo`.
 * @param path - Absolute path.
 * @returns `major:minor` of the longest mount point that contains the path.
 */
function mountDevice(path: string): string | undefined {
  let best: { readonly point: string; readonly device: string } | undefined;
  for (const line of readFileSync("/proc/self/mountinfo", "utf8").split("\n")) {
    const [, , device, , point] = line.split(" ");
    if (device === undefined || point === undefined) continue;
    const contains = path === point || path.startsWith(point === "/" ? "/" : `${point}/`);
    if (contains && (best === undefined || point.length > best.point.length))
      best = { point, device };
  }
  return best?.device;
}

/**
 * Resolves a partition to the disk it is on, which is what `io.max` limits.
 * @param device - `major:minor` of a block device.
 * @returns `major:minor` of its disk, or the device itself when it is not a partition.
 */
export function wholeDisk(device: string, sysfs = "/sys/dev/block"): string | undefined {
  const link = join(sysfs, device);
  if (!existsSync(link)) return undefined;
  const directory = realpathSync(link);
  if (!existsSync(join(directory, "partition"))) return device;
  const parent = join(dirname(directory), "dev");
  return existsSync(parent) ? readFileSync(parent, "utf8").trim() : undefined;
}
